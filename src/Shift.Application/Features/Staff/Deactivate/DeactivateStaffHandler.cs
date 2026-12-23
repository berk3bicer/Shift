using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Deactivate;

public class DeactivateStaffHandler : IRequestHandler<DeactivateStaffCommand, DeactivateStaffResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public DeactivateStaffHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<DeactivateStaffResult> Handle(DeactivateStaffCommand request, CancellationToken ct)
    {
        // Global tenant filtresi: başka tenant'ın kullanıcısı görünmez → "bulunamadı" (IDOR koruması).
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");

        // Kendini pasifleştiren kullanıcı hesabını kilitler (kurtarma derdi doğar);
        // son-owner-kendini-kilitler senaryosunu da baştan kapatır.
        if (user.Id == _currentUser.GetUserId())
            throw new InvalidOperationException("Kendinizi pasifleştiremezsiniz.");

        // Zaten pasifse 400 — idempotent davranmak yanlış id'yi / çift tıkı sessizce yutar.
        // (Davet-bekleyen de IsActive=false: onu "pasifleştirmek" zaten anlamsız, aynı mesaj yeter.)
        if (!user.IsActive)
            throw new InvalidOperationException("Kullanıcı zaten pasif.");

        // Son aktif Owner pasifleşirse işletme sahipsiz kalır (ayar/fatura/owner-yetkili
        // işler kilitlenir). Owner'sa tenant'ta başka aktif Owner şart.
        var isOwner = await _db.UserRoles
            .Where(ur => ur.UserId == user.Id)
            .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => r.Type)
            .AnyAsync(t => t == RoleType.Owner, ct);

        if (isOwner)
        {
            var otherActiveOwnerExists = await _db.UserRoles
                .Where(ur => ur.UserId != user.Id)
                .Join(_db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, r.Type })
                .Where(x => x.Type == RoleType.Owner)
                .Join(_db.Users, x => x.UserId, u => u.Id, (x, u) => u.IsActive)
                .AnyAsync(active => active, ct);

            if (!otherActiveOwnerExists)
                throw new InvalidOperationException(
                    "Son aktif işletme sahibi pasifleştirilemez. Önce başka bir sahip atayın.");
        }

        user.IsActive = false;

        // Açık oturumlarını kapat: yeni erişim token'ı alamasın.
        var sessions = await _db.RefreshTokens
            .Where(rt => rt.UserId == user.Id && (!rt.IsRevoked || rt.RotatedAt != null))
            .ToListAsync(ct);
        foreach (var session in sessions)
            session.Revoke();

        // Telefonuna artık bildirim gitmesin: vardiya, isim ve notlar ekibin içindedir.
        _db.PushSubscriptions.RemoveRange(
            await _db.PushSubscriptions.Where(p => p.UserId == user.Id).ToListAsync(ct));

        var opened = await OpenShiftsAsync(user, ct);
        await CloseRequestsAsync(user, ct);
        var tasks = await ReleaseTasksAsync(user, ct);
        await _db.SaveChangesAsync(ct);
        return new DeactivateStaffResult(opened, tasks);
    }

    // Başlamamış vardiyalar sahipsiz kalır (yönetici yerine birini yazar), kişinin bekleyen istekleri kapanır.
    private async Task<int> OpenShiftsAsync(User user, CancellationToken ct)
    {
        var now = BusinessTime.Now();
        var shifts = await _db.Shifts.Where(s => s.UserId == user.Id && s.StartTime > now).ToListAsync(ct);
        foreach (var shift in shifts)
        {
            await ShiftHandover.CloseOpenAsync(_db, shift, null, ct);
            shift.UserId = null;
            shift.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var s in await _db.ShiftSwaps.Where(s => s.RequestedByUserId == user.Id && s.Status == SwapStatus.Pending && s.Type == SwapType.Take).ToListAsync(ct))
        {
            s.Status = SwapStatus.Rejected;
            s.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var t in await _db.ShiftTrades.Where(t => (t.RequesterUserId == user.Id || t.TargetUserId == user.Id)
                     && (t.Status == TradeStatus.AwaitingColleague || t.Status == TradeStatus.AwaitingManager)).ToListAsync(ct))
        {
            t.Status = TradeStatus.Cancelled;
            t.UpdatedAt = DateTime.UtcNow;
            Notifier.Add(_db, t.RequesterUserId == user.Id ? t.TargetUserId : t.RequesterUserId, NotificationType.TradeRejected,
                $"{user.FullName} ile takasın iptal oldu.", t.Id);
        }
        return shifts.Count;
    }

    // Bekleyen izin ve müsaitlik talepleri yöneticinin onay kuyruğunda kalmasın. Onaylı izinler geçmiştir, durur.
    private async Task CloseRequestsAsync(User user, CancellationToken ct)
    {
        foreach (var r in await _db.TimeOffRequests.Where(r => r.UserId == user.Id && r.Status == TimeOffStatus.Pending).ToListAsync(ct))
        {
            r.Status = TimeOffStatus.Cancelled;
            r.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var a in await _db.Availabilities.Where(a => a.UserId == user.Id && a.Status == AvailabilityStatus.Pending).ToListAsync(ct))
        {
            a.Status = AvailabilityStatus.Rejected;
            a.DecidedByUserId = _currentUser.GetUserId();
            a.UpdatedAt = DateTime.UtcNow;
        }
    }

    // Bitmemiş görevler "Atanmamış"a döner; yoksa kimsenin ekranında görünmeden beklerler.
    private async Task<int> ReleaseTasksAsync(User user, CancellationToken ct)
    {
        var tasks = await _db.Tasks.Where(t => t.AssignedUserId == user.Id && t.Status != TaskItemStatus.Done).ToListAsync(ct);
        foreach (var t in tasks)
        {
            t.AssignedUserId = null;
            t.UpdatedAt = DateTime.UtcNow;
        }
        return tasks.Count;
    }
}
