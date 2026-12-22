using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Checklists.Update;

public class UpdateChecklistHandler : IRequestHandler<UpdateChecklistCommand, Unit>
{
    private readonly IShiftDbContext _db;

    public UpdateChecklistHandler(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<Unit> Handle(UpdateChecklistCommand request, CancellationToken ct)
    {
        // Şablonu çek (Items navigation'ını YÜKLEME — fixup çakışmasından kaçın; tenant filtreli).
        var checklist = await _db.Checklists.FirstOrDefaultAsync(c => c.Id == request.Id, ct);
        if (checklist is null)
            throw new InvalidOperationException("Kontrol listesi şablonu bulunamadı.");

        await ChecklistInputs.ApplyAsync(_db, checklist, request, ct);
        checklist.UpdatedAt = DateTime.UtcNow;

        // Maddeleri TAMAMEN değiştir: eskileri açıkça sil, yenileri açık FK ile ekle.
        _db.ChecklistItems.RemoveRange(await _db.ChecklistItems.Where(i => i.ChecklistId == checklist.Id).ToListAsync(ct));
        var items = ChecklistInputs.Items(request);
        foreach (var item in items)
        {
            item.ChecklistId = checklist.Id;
            _db.ChecklistItems.Add(item);
        }

        var today = DateOnly.FromDateTime(BusinessTime.Now());
        foreach (var run in await ChecklistInputs.UntouchedAsync(_db, checklist.Id, today, ct))
        {
            var elsewhere = checklist.BranchId is { } b && b != run.BranchId;
            if (run.StartedByUserId is null && (elsewhere || !ChecklistPlanner.RunsOn(checklist.Days, run.RunDate)))
            {
                _db.ChecklistRuns.Remove(run);   // kendiliğinden açılmıştı, artık o güne/şubeye ait değil
                continue;
            }
            run.ChecklistName = checklist.Name;
            run.Type = checklist.Type;
            run.InLogbook = checklist.InLogbook;
            _db.ChecklistRunItems.RemoveRange(run.Items.ToList());
            foreach (var item in items)
            {
                var copy = ChecklistPlanner.Copy(item);
                copy.TenantId = checklist.TenantId;
                copy.ChecklistRunId = run.Id;
                _db.ChecklistRunItems.Add(copy);
            }
        }

        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
