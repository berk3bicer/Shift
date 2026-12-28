using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Yayındaki bir vardiya el değiştirince (yönetici atadı ya da sorulan kişi kabul etti) o vardiya için
// açık kalan işleri kapatır: havuz talepleri boşuna beklemesin, eski teklif sonradan kabul edilemesin.
// SaveChanges çağırana aittir.
public static class ShiftHandover
{
    public static async Task CloseOpenAsync(
        IShiftDbContext db, Shift.Domain.Entities.Shift shift, Guid? newUserId, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        // Havuza bırakılmış ya da havuzdan alınmış olması artık önemli değil: yeni sahibinin olağan vardiyası.
        if (shift.Status is ShiftStatus.UpForGrabs or ShiftStatus.Filled) shift.Status = ShiftStatus.Published;

        foreach (var s in await db.ShiftSwaps.Where(s => s.ShiftId == shift.Id && s.Status == SwapStatus.Pending).ToListAsync(ct))
        {
            // Bırakmak isteyenden vardiya zaten alındı; almak isteyen aldıysa isteği yerine geldi.
            var granted = s.Type == SwapType.Give ? s.RequestedByUserId != newUserId : s.RequestedByUserId == newUserId;
            s.Status = granted ? SwapStatus.Approved : SwapStatus.Rejected;
            s.UpdatedAt = now;
            if (s.Type == SwapType.Take && !granted)
                Notifier.Add(db, s.RequestedByUserId, NotificationType.ShiftPoolRejected,
                    $"Almak istediğin {DateText.Shift(shift.StartTime, shift.EndTime)} vardiyası artık açık değil.", shift.Id, branchId: shift.BranchId);
        }
        await CancelCoverAsync(db, shift.Id, ct);
    }

    public static async Task CancelCoverAsync(IShiftDbContext db, Guid shiftId, CancellationToken ct)
    {
        foreach (var r in await db.CoverRequests.Where(r => r.ShiftId == shiftId && r.Status == CoverStatus.Open).ToListAsync(ct))
        {
            r.Status = CoverStatus.Cancelled;
            r.UpdatedAt = DateTime.UtcNow;
        }
    }
}
