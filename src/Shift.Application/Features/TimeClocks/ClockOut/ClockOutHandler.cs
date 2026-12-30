using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.ClockOut;

public class ClockOutHandler : IRequestHandler<ClockOutCommand, ClockOutResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IClockQrService _qr;

    public ClockOutHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IClockQrService qr)
    {
        _db = db;
        _currentUser = currentUser;
        _qr = qr;
    }

    public async Task<ClockOutResult> Handle(ClockOutCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId();
        if (userId is null)
            throw new UnauthorizedAccessException("Oturum bulunamadı.");

        // ── AÇIK KAYDI BUL ──
        // Bu personelin çıkış yapılmamış (CheckOutTime == null) kaydı.
        // ClockIn aynı anda yalnızca bir açık kayda izin verdiği için
        // burada en fazla bir tane bulunur. Yoksa → giriş yapmadan çıkış yapılamaz.
        var openRecord = await _db.TimeClocks
            .FirstOrDefaultAsync(
                tc => tc.UserId == userId.Value && tc.CheckOutTime == null, ct);

        if (openRecord is null)
            throw new InvalidOperationException(
                "Açık bir giriş kaydın yok. Önce giriş yapmalısın.");

        // ── QR / yöntem kuralı ──
        // Token verildiyse geçerli olmalı. QR zorunluysa (ayar) token'sız çıkış yapılamaz.
        // Kodu okutamayan istek gönderir, o çıkış onaya düşer.
        var settings = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        var method = request.Request ? ClockMethod.Request : ClockMethod.Manual;
        Guid? codeUserId = null;
        if (request.Offline is { } offline)
        {
            method = offline.Method;
            codeUserId = offline.Code?.OpenedBy;
        }
        else if (request.Code is not null || !string.IsNullOrEmpty(request.QrToken))
        {
            var code = request.Code ?? _qr.Read(openRecord.BranchId, request.QrToken)
                ?? throw new InvalidOperationException("QR kodunun süresi doldu. Ekrandaki güncel kodu okut.");
            codeUserId = code.OpenedBy;
            method = codeUserId is null ? ClockMethod.Screen : ClockMethod.QR;
        }
        else if (!request.Request && (settings?.RequireQrClock ?? true))
        {
            throw new InvalidOperationException("Çıkış için şubedeki QR kodu okutmalısın.");
        }

        var now = request.Offline?.At ?? BusinessTime.Now(); // duvar saati: vardiyalarla aynı eksen

        // Güvenlik kontrolü: çıkış, girişten önce olamaz (saat/timezone anomalisi).
        // Normalde imkânsız ama veri bütünlüğü için koruyoruz.
        if (now < openRecord.CheckInTime)
            throw new InvalidOperationException(
                "Çıkış zamanı giriş zamanından önce olamaz.");
        if (request.Offline is not null && await _db.ClockBreaks.AnyAsync(
                b => b.TimeClockId == openRecord.Id && b.RejectedAt == null && (b.StartTime > now || b.EndTime > now), ct))
            throw new InvalidOperationException("Bu saatten sonra yazılmış bir molan var. Yöneticin saati düzeltebilir.");

        // ── KAYDI KAPAT ──
        openRecord.CheckOutTime = now;
        openRecord.CheckOutMethod = method;
        openRecord.CheckOutCodeUserId = codeUserId;
        var needsApproval = await ClockRequests.NeedsApprovalAsync(_db, userId.Value, ct);
        openRecord.CheckOutPending = ClockRequests.Waits(method) && needsApproval;
        await LateLeave.CheckAsync(_db, openRecord, ct);

        // Yanıtsız mola isteği düşer; süren mola çıkış saatinde kapanır. Dönüşü unutmuş olabilir
        // (QR ile çıksa bile): sahibinki dışında karar bekler.
        var unfinished = await _db.ClockBreaks
            .Where(b => b.TimeClockId == openRecord.Id && b.EndTime == null && b.RejectedAt == null)
            .ToListAsync(ct);
        _db.ClockBreaks.RemoveRange(unfinished.Where(b => b.StartTime == null));
        var onBreak = unfinished.FirstOrDefault(b => b.StartTime != null);
        if (onBreak is not null)
        {
            onBreak.EndTime = now;
            onBreak.EndMethod = method;
            onBreak.EndCodeUserId = codeUserId;
            onBreak.EndPending = needsApproval;
            onBreak.UpdatedAt = DateTime.UtcNow;
        }
        var breakText = onBreak is { EndPending: true } ? " Moladan dönüşü yazılmamış." : "";

        // Tek işlem için tek bildirim.
        if (openRecord.CheckOutPending)
        {
            ClockRequests.AddNote(openRecord, request.Note);
            await ClockRequests.NotifyAsync(_db, openRecord, method, $"çıkış yaptı, saat {now:HH:mm}."
                + (openRecord.LateLeaveFrom is { } end ? $" Vardiyası {end:HH:mm} bitiyordu, {LateLeave.Duration(LateLeave.Minutes(end, now))} geç." : "")
                + breakText,
                request.Note, ct);
        }
        else if (openRecord.LateLeaveFrom is not null)
        {
            await LateLeave.NotifyAsync(_db, openRecord, ct, breakText);
        }
        else if (onBreak is { EndPending: true })
        {
            await ClockRequests.ApproversAsync(_db, openRecord, NotificationType.BreakRequested,
                $"çıkış yaptı, saat {now:HH:mm}.{breakText} Onayını bekliyor.", null, ct);
        }
        openRecord.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);

        // Çalışılan süre = çıkış - giriş (dakika). Mesai hesabı (Gün 10)
        // bunu saat bazında ve İş Kanunu çarpanlarıyla işleyecek; burada
        // sadece ham süreyi bilgi olarak döneriz.
        var workedMinutes = (now - openRecord.CheckInTime).TotalMinutes;

        return new ClockOutResult(
            openRecord.Id,
            openRecord.CheckInTime,
            now,
            workedMinutes,
            openRecord.LateLeaveFrom is { } from ? LateLeave.Minutes(from, now) : null);
    }
}