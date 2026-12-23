using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.ClockIn;

public class ClockInHandler : IRequestHandler<ClockInCommand, ClockInResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IClockQrService _qr;

    public ClockInHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IClockQrService qr)
    {
        _db = db;
        _currentUser = currentUser;
        _qr = qr;
    }

    public async Task<ClockInResult> Handle(ClockInCommand request, CancellationToken ct)
    {
        // Giriş yapan = login olan kullanıcı (token'dan, sahtelenemez).
        var userId = _currentUser.GetUserId();
        if (userId is null)
            throw new UnauthorizedAccessException("Oturum bulunamadı.");

        // ── 1) ŞUBE GÜVENLİĞİ (IDOR koruması) ──
        // Şube gerçekten bizim tenant'ımıza mı ait? Global filter altında
        // AnyAsync → başka tenant'ın şubesine giriş yapılamaz.
        var branchExists = await _db.Branches
            .AnyAsync(b => b.Id == request.BranchId, ct);
        if (!branchExists)
            throw new InvalidOperationException("Şube bulunamadı.");

        // ── 2) AÇIK KAYIT KONTROLÜ (state machine) ──
        // Bu personelin çıkış yapılmamış (CheckOutTime == null) bir kaydı var mı?
        // Varsa ikinci giriş YASAK — önce çıkış yapmalı. (UserId+CheckOutTime index'i
        // bu sorguyu hızlandırır.)
        var hasOpenRecord = await _db.TimeClocks
            .AnyAsync(tc => tc.UserId == userId.Value && tc.CheckOutTime == null, ct);
        if (hasOpenRecord)
            throw new InvalidOperationException(
                "Zaten açık bir giriş kaydın var. Önce çıkış yapmalısın.");

        // ── QR / yöntem kuralı ──
        // QR ile girişte kod geçerli olmalı. QR zorunluysa (ayar) panel düğmesiyle giriş kapalı.
        var settings = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (request.Method == ClockMethod.QR)
        {
            if (!_qr.Validate(request.BranchId, request.QrToken))
                throw new InvalidOperationException("QR kodunun süresi doldu. Ekrandaki güncel kodu okut.");
        }
        else if (settings?.RequireQrClock == true)
        {
            throw new InvalidOperationException("Giriş için şubedeki QR kodu okutmalısın.");
        }
        var lateGraceMinutes = settings?.LateGraceMinutes ?? 5;

        var now = BusinessTime.Now(); // duvar saati: vardiyalarla aynı eksen

        // ── 3) GEÇ GİRİŞ TESPİTİ ──
        // Giriş anına uyan vardiya bulunur (kural: ShiftMatcher). Giriş, vardiya başlangıcı +
        // tolerans'tan sonraysa geç. Vardiya yoksa (plansız giriş) ya da aynı vardiyaya mola
        // dönüşüyse geç sayılmaz.
        var (todaysShift, isReturn) = await ShiftMatcher.FindAsync(
            _db, userId.Value, request.BranchId, now, null, ct);
        var isLate = todaysShift is not null && !isReturn
            && now > todaysShift.StartTime.AddMinutes(lateGraceMinutes);

        // ── 4) PUANTAJ KAYDINI OLUŞTUR ──
        // CheckOutTime null → kayıt "açık". TenantId SaveChanges interceptor'da damgalanır.
        var timeClock = new TimeClock
        {
            UserId = userId.Value,
            BranchId = request.BranchId,
            CheckInTime = now,
            CheckOutTime = null,
            Method = request.Method,
            IsLate = isLate,
            ShiftId = todaysShift?.Id
        };
        _db.TimeClocks.Add(timeClock);

        // ── 5) GEÇ GİRİŞTE YÖNETİCİ BİLDİRİMİ ──
        // Geç gelindiyse şubenin yöneticilerine + sahiplere bildirim.
        if (isLate)
        {
            await NotifyManagersAsync(request.BranchId, userId.Value, todaysShift!.StartTime, now, ct);
        }

        // Kayıt + bildirimler aynı SaveChanges'te → atomik.
        await _db.SaveChangesAsync(ct);

        return new ClockInResult(timeClock.Id, timeClock.CheckInTime, isLate);
    }

    // Geç giriş bildirimini alacak yöneticileri bulur ve Notification ekler.
    // Hedef: (a) bu şubeye atanmış Manager'lar (UserBranch üzerinden)
    //        (b) tüm Owner'lar (Owner UserBranch'te yok — kapsamı tüm tenant).
    private async Task NotifyManagersAsync(
        Guid branchId, Guid lateUserId, DateTime shiftStart, DateTime now, CancellationToken ct)
    {
        var name = await _db.Users.Where(u => u.Id == lateUserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
        var message = $"{name} {shiftStart:HH:mm} vardiyasına {(int)(now - shiftStart).TotalMinutes} dakika geç girdi.";

        // (a) Bu şubedeki Manager rolüne sahip kullanıcı id'leri.
        var branchManagerIds = await _db.UserBranches
            .Where(ub => ub.BranchId == branchId)
            .Join(_db.UserRoles, ub => ub.UserId, ur => ur.UserId,
                  (ub, ur) => new { ub.UserId, ur.Role.Type })
            .Where(x => x.Type == RoleType.Manager)
            .Select(x => x.UserId)
            .Distinct()
            .ToListAsync(ct);

        // (b) Tüm Owner kullanıcı id'leri (şube bağımsız).
        var ownerIds = await _db.UserRoles
            .Where(ur => ur.Role.Type == RoleType.Owner)
            .Select(ur => ur.UserId)
            .Distinct()
            .ToListAsync(ct);

        // Birleştir, tekilleştir, geç gelen kişinin kendisini çıkar
        // (kişi hem geç gelen hem owner olabilir — kendine bildirim gitmesin).
        var targetIds = branchManagerIds
            .Union(ownerIds)
            .Where(id => id != lateUserId)
            .ToList();

        foreach (var managerId in targetIds)
        {
            _db.Notifications.Add(new Notification
            {
                UserId = managerId,
                Type = NotificationType.LateClockIn,
                Message = message,
                RelatedEntityId = lateUserId,   // hangi personel
                IsRead = false
            });
        }
    }
}