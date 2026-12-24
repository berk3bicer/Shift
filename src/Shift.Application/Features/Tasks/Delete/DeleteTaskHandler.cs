using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.Delete;

public class DeleteTaskHandler : IRequestHandler<DeleteTaskCommand, Unit>, IRequestHandler<DeleteDoneTasksCommand, int>
{
    private readonly IShiftDbContext _db;
    private readonly IFileStorage _storage;

    public DeleteTaskHandler(IShiftDbContext db, IFileStorage storage)
    {
        _db = db;
        _storage = storage;
    }

    public async Task<Unit> Handle(DeleteTaskCommand request, CancellationToken ct)
    {
        // global filter → sadece bu tenant'ın görevi bulunur (IDOR koruması).
        var task = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == request.Id, ct);
        if (task is null)
            throw new InvalidOperationException("Görev bulunamadı.");

        await RemoveAsync([task], ct);
        return Unit.Value;
    }

    // Seçim ekranda dururken yeniden açılmış ya da başkasının sildiği görev atlanır, gerisi silinir.
    public async Task<int> Handle(DeleteDoneTasksCommand request, CancellationToken ct)
    {
        var tasks = await _db.Tasks
            .Where(t => t.BranchId == request.BranchId && t.Status == TaskItemStatus.Done && request.Ids.Contains(t.Id))
            .ToListAsync(ct);
        await RemoveAsync(tasks, ct);
        return tasks.Count;
    }

    // Fotoğraflar görevle birlikte gider; dosya, kayıt silindikten sonra kaldırılır.
    private async Task RemoveAsync(List<TaskItem> tasks, CancellationToken ct)
    {
        var ids = tasks.Select(t => t.Id).ToList();
        var photos = await _db.Attachments
            .Where(a => a.OwnerType == AttachmentOwnerType.Task && ids.Contains(a.OwnerId)).ToListAsync(ct);
        _db.Attachments.RemoveRange(photos);
        _db.Tasks.RemoveRange(tasks);
        await _db.SaveChangesAsync(ct);
        foreach (var photo in photos) await _storage.DeleteAsync(photo.StorageKey, ct);
    }
}
