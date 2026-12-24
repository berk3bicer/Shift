using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Tasks.List;

namespace Shift.Application.Features.Tasks.Mine;

public class MyTasksHandler : IRequestHandler<MyTasksQuery, IReadOnlyList<TaskDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IFileStorage _storage;

    public MyTasksHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IFileStorage storage)
    {
        _storage = storage;
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<TaskDto>> Handle(MyTasksQuery request, CancellationToken ct)
    {
        // Kimlik JWT'den — client'tan UserId ALINMAZ (IDOR koruması). Tenant filtresi
        // otomatik; buna ek olarak ya görev çağırana atanmıştır, ya da kişiye değil çağıranın
        // pozisyonuna atanmıştır ve onun şubesindedir → başkasının görevi SIZMAZ.
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        var positionId = await _db.Users.Where(u => u.Id == userId).Select(u => u.PositionId).FirstOrDefaultAsync(ct);
        var branchIds = _db.UserBranches.Where(ub => ub.UserId == userId).Select(ub => ub.BranchId);

        var query = _db.Tasks.Where(t => t.AssignedUserId == userId
            || (t.AssignedUserId == null && t.AssignedPositionId != null
                && t.AssignedPositionId == positionId && branchIds.Contains(t.BranchId)));

        if (request.Status is { } status)
            query = query.Where(t => (int)t.Status == status);

        // Sıralama ListTasksQuery ile aynı: öncelik (yüksek önce), sonra son tarih.
        var tasks = await query
            .OrderByDescending(t => t.Priority)
            .ThenBy(t => t.DueDate ?? DateTime.MaxValue)
            .Select(t => new TaskDto(
                t.Id,
                t.BranchId,
                t.Title,
                t.Description,
                t.DueDate,
                (int)t.Priority,
                (int)t.Category,
                (int)t.Status,
                t.AssignedUserId,
                t.AssignedUser != null ? t.AssignedUser.FullName : null,
                t.AssignedPositionId,
                t.AssignedPosition != null ? t.AssignedPosition.Name : null,
                t.StartedAt,
                t.CompletedAt,
                t.RequiresPhoto,
                null,
                t.Reply,
                t.ReplyByUser != null ? t.ReplyByUser.FullName : null))
            .ToListAsync(ct);

        return await TaskPhotos.AddAsync(_db, _storage, tasks, ct);
    }
}
