using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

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
                "Açık bir giriş kaydınız yok. Önce giriş yapmalısınız.");

        // ── QR / yöntem kuralı ──
        // Token verildiyse geçerli olmalı. QR zorunluysa (ayar) token'sız çıkış yapılamaz.
        var settings = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (!string.IsNullOrEmpty(request.QrToken))
        {
            if (!_qr.Validate(openRecord.BranchId, request.QrToken))
                throw new InvalidOperationException("QR kodunun süresi doldu. Ekrandaki güncel kodu okutun.");
        }
        else if (settings?.RequireQrClock == true)
        {
            throw new InvalidOperationException("Çıkış için şubedeki QR kodu okutmalısınız.");
        }

        var now = BusinessTime.Now(); // duvar saati: vardiyalarla aynı eksen

        // Güvenlik kontrolü: çıkış, girişten önce olamaz (saat/timezone anomalisi).
        // Normalde imkânsız ama veri bütünlüğü için koruyoruz.
        if (now < openRecord.CheckInTime)
            throw new InvalidOperationException(
                "Çıkış zamanı giriş zamanından önce olamaz.");

        // ── KAYDI KAPAT ──
        openRecord.CheckOutTime = now;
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
            workedMinutes);
    }
}