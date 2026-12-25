using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool;

// Havuzdaki açık vardiyanın personele bildirimi (yöneticiye giden: Notifier). SaveChanges
// çağıran handler'a ait — burası yalnızca _db.Notifications.Add yapar.
internal static class ShiftPoolNotifications
{
    // Aynı şube + aynı pozisyondaki personele bildirim (rol bazlı görünürlükle aynı kriter).
    public static async Task NotifyEligibleStaffAsync(
        IShiftDbContext db, Guid branchId, Guid positionId, Guid excludeUserId,
        NotificationType type, string message, Guid relatedEntityId, CancellationToken ct)
    {
        var eligibleUserIds = await db.Users
            .Where(u => u.PositionId == positionId
                     && u.Id != excludeUserId
                     && db.UserBranches.Any(ub => ub.UserId == u.Id && ub.BranchId == branchId))
            .Select(u => u.Id)
            .ToListAsync(ct);

        foreach (var userId in eligibleUserIds)
        {
            db.Notifications.Add(new Notification
            {
                UserId = userId,
                Type = type,
                Message = message,
                RelatedEntityId = relatedEntityId,
                BranchId = branchId,
                IsRead = false
            });
        }
    }
}
