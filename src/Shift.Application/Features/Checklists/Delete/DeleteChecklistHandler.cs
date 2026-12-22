using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Checklists.Delete;

// "Silme" = SOFT-DELETE (IsActive=false), hard delete DEĞİL. Neden: geçmiş çalıştırmalar
// (ChecklistRun) şablona FK Restrict ile bağlı; gerçek silme onları kıracağı için yasak.
public class DeleteChecklistHandler : IRequestHandler<DeleteChecklistCommand, Unit>
{
    private readonly IShiftDbContext _db;

    public DeleteChecklistHandler(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<Unit> Handle(DeleteChecklistCommand request, CancellationToken ct)
    {
        // global filter → sadece bu tenant'ın şablonu (IDOR koruması).
        var checklist = await _db.Checklists.FirstOrDefaultAsync(c => c.Id == request.Id, ct);
        if (checklist is null)
            throw new InvalidOperationException("Kontrol listesi şablonu bulunamadı.");

        checklist.IsActive = false;            // soft-disable
        checklist.UpdatedAt = DateTime.UtcNow;
        // Bugün kendiliğinden açılıp kimsenin dokunmadığı tur da kalkar; yoksa silinen iş ekibin önünde durur.
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        _db.ChecklistRuns.RemoveRange((await ChecklistInputs.UntouchedAsync(_db, checklist.Id, today, ct))
            .Where(r => r.StartedByUserId is null));
        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
