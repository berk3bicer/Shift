using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.Create;

// Yeni görevi ekler ve atananlara haber verir (tek tek ve favorilerden ekleme ortak). Kaydetmek çağırana aittir.
internal static class TaskAssignment
{
    public static async Task AddAsync(IShiftDbContext db, TaskItem task, CancellationToken ct)
    {
        db.Tasks.Add(task);

        // else-if: ikisi de doluysa çift bildirim olmasın (spec'te tek alan dolu).
        if (task.AssignedUserId is { } assignedTo)
            Notifier.Add(db, assignedTo, NotificationType.TaskAssigned,
                $"\"{task.Title}\" görevi sana verildi.", task.Id, branchId: task.BranchId);
        else if (task.AssignedPositionId is { } posId)
        {
            // Hedef: görevin şubesine atanmış ∩ bu pozisyondaki personel; oluşturan ve izinli olan hariç.
            var targetIds = await db.UserBranches
                .Where(ub => ub.BranchId == task.BranchId)
                .Join(db.Users, ub => ub.UserId, u => u.Id, (ub, u) => u)
                .Where(u => u.PositionId == posId && u.Id != task.CreatedByUserId)
                .Select(u => u.Id)
                .Distinct()
                .ToListAsync(ct);
            var due = task.DueDate is { } d ? DateOnly.FromDateTime(d) : (DateOnly?)null;
            foreach (var targetId in await LeaveQuiet.AtWorkAsync(db, targetIds, ct, due))
                Notifier.Add(db, targetId, NotificationType.TaskAssigned,
                    $"\"{task.Title}\" görevi pozisyonuna verildi.", task.Id, branchId: task.BranchId);
        }
    }
}
