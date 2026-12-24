using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Overtime.Close;

// Dönem kapanış akışının kalbi: hesapla → dondur → kilitle → yaz.
public class CloseOvertimePeriodHandler
    : IRequestHandler<CloseOvertimePeriodCommand, Guid>
{
    private readonly IShiftDbContext _db;
    private readonly IOvertimeCalculator _calculator;
    private readonly ICurrentUserProvider _currentUser;

    public CloseOvertimePeriodHandler(
        IShiftDbContext db,
        IOvertimeCalculator calculator,
        ICurrentUserProvider currentUser)
    {
        _db = db;
        _calculator = calculator;
        _currentUser = currentUser;
    }

    public async Task<Guid> Handle(
        CloseOvertimePeriodCommand request, CancellationToken ct)
    {
        // Süren dönem kapanmaz: kapanıştan sonraki giriş-çıkışlar hiçbir bordroya girmezdi.
        if (request.To >= DateOnly.FromDateTime(BusinessTime.Now()))
            throw new InvalidOperationException(
                $"Dönem henüz bitmedi. {request.To:dd.MM.yyyy} gününden sonra kapatabilirsin.");

        // ── 1) Aynı dönem kaydı var mı? Varsa kilit durumuna göre davran ──
        //   - Kilitli kayıt varsa  → HATA (önce unlock gerekir; bordro korunur).
        //   - Kilitsiz kayıt varsa → ÜZERİNE yeniden yaz (recalculate akışı).
        //   - Hiç yoksa            → yeni oluştur.
        var existing = await _db.OvertimeRecords.FirstOrDefaultAsync(
            o => o.UserId == request.UserId
              && o.PeriodStart == request.From
              && o.PeriodEnd == request.To,
            ct);

        if (existing is { IsLocked: true })
            throw new InvalidOperationException(
                "Bu dönem zaten kapalı. Düzeltmek için önce kilidi açın.");

        // Tarihleri kesişen başka bir kapalı dönem varsa aynı günler iki kez ödenir.
        var overlap = await _db.OvertimeRecords
            .Where(o => o.UserId == request.UserId && o.IsLocked
                     && o.PeriodStart <= request.To && o.PeriodEnd >= request.From)
            .Select(o => new { o.PeriodStart, o.PeriodEnd })
            .FirstOrDefaultAsync(ct);
        if (overlap is not null)
            throw new InvalidOperationException(
                $"Bu tarihler kapalı {overlap.PeriodStart:dd.MM.yyyy}–{overlap.PeriodEnd:dd.MM.yyyy} dönemiyle çakışıyor.");

        // Çıkışı girilmemiş kayıt bordroya hiç girmez → dönem kapanmadan tamamlanmalı.
        // Haftanın dönemden önceki günleri de sayılır: fazla mesai eşiğini etkilerler.
        var openFrom = PayrollWeek.StartOf(request.From).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var openTo = request.To.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var openDays = await _db.TimeClocks
            .Where(t => t.UserId == request.UserId && t.CheckOutTime == null
                     && t.CheckInTime >= openFrom && t.CheckInTime < openTo)
            .OrderBy(t => t.CheckInTime)
            .Select(t => t.CheckInTime)
            .ToListAsync(ct);
        if (openDays.Count > 0)
            throw new InvalidOperationException(
                $"Çıkışı girilmemiş puantaj kaydı var ({string.Join(", ", openDays.Select(d => d.ToString("dd.MM")).Distinct())}). Önce Puantaj'dan tamamlayın.");

        // Kod okutulmadan yapılan giriş/çıkışa ve geç çıkışa karar verilmeden saatler kesin değildir.
        var undecided = await _db.TimeClocks
            .Where(t => t.UserId == request.UserId && (t.CheckInPending || t.CheckOutPending || (t.LateLeaveFrom != null && t.LateLeaveApproved == null))
                     && t.CheckInTime >= openFrom && t.CheckInTime < openTo)
            .OrderBy(t => t.CheckInTime)
            .Select(t => t.CheckInTime)
            .ToListAsync(ct);
        if (undecided.Count > 0)
            throw new InvalidOperationException(
                $"Onay bekleyen giriş-çıkış var ({string.Join(", ", undecided.Select(d => d.ToString("dd.MM")).Distinct())}). Önce Puantaj'dan karar ver.");

        // ── 2) Mesaiyi hesapla (saf servis) ──
        // Calculator personeli bulamazsa "Personel bulunamadı" fırlatır → 400.
        var summary = await _calculator.CalculateForUserAsync(
            request.UserId, request.From, request.To, ct);

        // Fazla mesai onayı zorunluysa onaysız haftalı dönem kapanmaz.
        var pending = summary.Weeks.Where(w => !w.Approved).Select(w => w.WeekStart).ToList();
        if (pending.Count > 0)
            throw new InvalidOperationException(
                $"{pending.Count} haftanın fazla mesaisi onay bekliyor. Önce onaylayın.");

        // ── 3) Haftalık kırılımı Domain snapshot'ına map'le (jsonb'ye gidecek) ──
        var now = DateTime.UtcNow;
        var weekSnapshots = summary.Weeks.Select(w => new OvertimeWeekSnapshot
        {
            WeekStart = w.WeekStart,
            TotalHours = w.TotalHours,
            NormalHours = w.NormalHours,
            OvertimeHours = w.OvertimeHours
        }).ToList();

        OvertimeRecord record;

        if (existing is not null)
        {
            // ── Recalculate: kilitsiz mevcut kaydın ÜZERİNE yaz ──
            // Kayıt korunur (Id, CreatedAt, unlock audit'i sabit); değerler tazelenir.
            record = existing;
            record.TotalHours = summary.TotalHours;
            record.NormalHours = summary.NormalHours;
            record.OvertimeHours = summary.OvertimeHours;
            record.AppliedHourlyRate = summary.AppliedHourlyRate;
            record.OvertimeMultiplier = summary.OvertimeMultiplier;
            record.NightPremium = summary.NightPremium;
            record.WeekendPremium = summary.WeekendPremium;
            record.HolidayPremium = summary.HolidayPremium;
            record.GrossAmount = summary.GrossAmount;
            record.Weeks = weekSnapshots;

            // Yeniden kilitle. LockedAt/LockedBy tazelenir; UnlockedAt/By DURUR (denetim izi).
            record.IsLocked = true;
            record.LockedAt = now;
            record.LockedByUserId = _currentUser.GetUserId();
        }
        else
        {
            // ── Yeni kayıt: dönemi ilk kez kapat ──
            record = new OvertimeRecord
            {
                UserId = request.UserId,
                PeriodStart = request.From,
                PeriodEnd = request.To,
                TotalHours = summary.TotalHours,
                NormalHours = summary.NormalHours,
                OvertimeHours = summary.OvertimeHours,

                // Ücret snapshot'ı: kapanış anındaki saat ücreti + çarpan + brüt.
                // Ücret tanımsızsa (pozisyon/HourlyRate yok) üçü de null gelir.
                AppliedHourlyRate = summary.AppliedHourlyRate,
                OvertimeMultiplier = summary.OvertimeMultiplier,
                NightPremium = summary.NightPremium,
                WeekendPremium = summary.WeekendPremium,
                HolidayPremium = summary.HolidayPremium,
                GrossAmount = summary.GrossAmount,

                Weeks = weekSnapshots,

                // Kayıt doğduğu anda donmuş. Kim kapattı → token'dan.
                IsLocked = true,
                LockedAt = now,
                LockedByUserId = _currentUser.GetUserId()
            };

            // TenantId'yi elle set etmiyoruz — SaveChanges interceptor damgalıyor.
            _db.OvertimeRecords.Add(record);
        }

        Notifier.Add(_db, request.UserId, NotificationType.PayrollClosed,
            $"{request.From:dd.MM}–{request.To:dd.MM} dönemi bordron kapandı.", null);
        await _db.SaveChangesAsync(ct);

        return record.Id;
    }
}