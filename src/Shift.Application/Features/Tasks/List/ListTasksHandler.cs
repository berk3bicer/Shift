using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.List;

public class ListTasksHandler : IRequestHandler<ListTasksQuery, IReadOnlyList<TaskDto>>
{
    private readonly IShiftDbContext _db;

    private readonly IFileStorage _storage;

    public ListTasksHandler(IShiftDbContext db, IFileStorage storage)
    {
        _storage = storage;
        _db = db;
    }

    public async Task<IReadOnlyList<TaskDto>> Handle(ListTasksQuery request, CancellationToken ct)
    {
        // Tenant filtresi otomatik. Şube zorunlu; status/atama opsiyonel daraltma.
        var query = _db.Tasks.Where(t => t.BranchId == request.BranchId);

        if (request.Status is { } status)
            query = query.Where(t => (int)t.Status == status);

        if (request.AssignedUserId is { } userId)
            query = query.Where(t => t.AssignedUserId == userId);

        // Sıralama: öncelik (Acil önce, yüksek değer önce), sonra son tarih (yakın önce).
        // Tarihsiz görevler (null) sona düşer.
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
                null))
            .ToListAsync(ct);

        // Karta en son yüklenen fotoğraf düşer; bağlantı her okumada yeniden imzalanır.
        var ids = tasks.Select(t => t.Id).ToList();
        var photos = (await _db.Attachments
            .Where(a => a.OwnerType == AttachmentOwnerType.Task && ids.Contains(a.OwnerId))
            .OrderBy(a => a.CreatedAt)
            .Select(a => new { a.OwnerId, a.StorageKey })
            .ToListAsync(ct))
            .GroupBy(a => a.OwnerId).ToDictionary(g => g.Key, g => g.Last().StorageKey);
        for (var i = 0; i < tasks.Count; i++)
            if (photos.TryGetValue(tasks[i].Id, out var key))
                tasks[i] = tasks[i] with { PhotoUrl = await _storage.CreateDownloadUrlAsync(key, ct) };
        return tasks;
    }
}
