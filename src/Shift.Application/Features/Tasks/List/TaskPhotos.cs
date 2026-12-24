using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.List;

// Karta en son yüklenen fotoğraf düşer; bağlantı her okumada yeniden imzalanır.
internal static class TaskPhotos
{
    public static async Task<IReadOnlyList<TaskDto>> AddAsync(
        IShiftDbContext db, IFileStorage storage, List<TaskDto> tasks, CancellationToken ct)
    {
        var ids = tasks.Select(t => t.Id).ToList();
        var photos = (await db.Attachments
            .Where(a => a.OwnerType == AttachmentOwnerType.Task && ids.Contains(a.OwnerId))
            .OrderBy(a => a.CreatedAt)
            .Select(a => new { a.OwnerId, a.StorageKey })
            .ToListAsync(ct))
            .GroupBy(a => a.OwnerId).ToDictionary(g => g.Key, g => g.Last().StorageKey);
        for (var i = 0; i < tasks.Count; i++)
            if (photos.TryGetValue(tasks[i].Id, out var key))
                tasks[i] = tasks[i] with { PhotoUrl = await storage.CreateDownloadUrlAsync(key, ct) };
        return tasks;
    }
}
