using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Checklists;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ChecklistRuns.Delete;

// Yanlışlıkla açılan turu kaldırır: yalnız bugünün, hiç dokunulmamış turu.
public record DeleteChecklistRunCommand(Guid RunId) : IRequest;

public class DeleteChecklistRunHandler : IRequestHandler<DeleteChecklistRunCommand>
{
    private readonly IShiftDbContext _db;

    public DeleteChecklistRunHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(DeleteChecklistRunCommand request, CancellationToken ct)
    {
        var run = await _db.ChecklistRuns.Include(r => r.Checklist).FirstOrDefaultAsync(r => r.Id == request.RunId, ct)
            ?? throw new KeyNotFoundException("Kontrol listesi bulunamadı.");
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        if (run.RunDate != today)
            throw new InvalidOperationException("Yalnız bugün açılan liste silinebilir.");
        var untouched = (await ChecklistInputs.UntouchedAsync(_db, run.ChecklistId, today, ct)).FirstOrDefault(r => r.Id == run.Id);
        if (untouched is null || untouched.Items.Any(i => i.Note != null || i.Comment != null || i.Value != null))
            throw new InvalidOperationException("Üzerinde işlem yapılmış liste silinemez.");
        // Günü gelen listeyi süpürme yeniden açar; silmek işe yaramaz.
        if (run.Checklist.IsActive && run.Checklist.Days != 0 && ChecklistPlanner.RunsOn(run.Checklist.Days, today))
            throw new InvalidOperationException("Bu liste günü gelince kendiliğinden açılır; silinse de yeniden açılır. Kaldırmak için listenin kendisini düzenle ya da sil.");

        _db.Notifications.RemoveRange(await _db.Notifications.Where(n => n.RelatedEntityId == run.Id
            && (n.Type == NotificationType.ChecklistDue || n.Type == NotificationType.ChecklistMissed)).ToListAsync(ct));
        _db.ChecklistRuns.Remove(run);
        await _db.SaveChangesAsync(ct);
    }
}
