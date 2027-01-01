using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Branches.Delete;

// Yalnız hiç kaydı olmayan (yanlışlıkla açılan) şube silinir. Yalnız işletme sahibi (AccessPolicy).
public record DeleteBranchCommand(Guid Id) : IRequest;

public class DeleteBranchHandler : IRequestHandler<DeleteBranchCommand>
{
    private readonly IShiftDbContext _db;

    public DeleteBranchHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(DeleteBranchCommand request, CancellationToken ct)
    {
        var branch = await _db.Branches.FirstOrDefaultAsync(b => b.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Şube bulunamadı.");
        var id = branch.Id;
        if (!await _db.Branches.AnyAsync(b => b.Id != id && b.IsActive, ct))
            throw new InvalidOperationException("Tek şube silinemez.");
        if (await HasRecordsAsync(id, ct))
            throw new InvalidOperationException("Bu şubede kayıt var, silinemez.");
        // Yalnız burada çalışan kişi şubesiz kalmasın.
        if (await _db.UserBranches.AnyAsync(ub => ub.BranchId == id && ub.User.ErasedAt == null
                && !_db.UserBranches.Any(o => o.UserId == ub.UserId && o.BranchId != id), ct))
            throw new InvalidOperationException("Bu şubede çalışan kişiler var. Önce onları başka şubeye al.");

        _db.UserBranches.RemoveRange(await _db.UserBranches.Where(ub => ub.BranchId == id).ToListAsync(ct));
        _db.Branches.Remove(branch);
        await _db.SaveChangesAsync(ct);
    }

    private async Task<bool> HasRecordsAsync(Guid id, CancellationToken ct)
        => await _db.Shifts.AnyAsync(x => x.BranchId == id, ct)
            || await _db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]).AnyAsync(x => x.BranchId == id, ct)
            || await _db.Tasks.AnyAsync(x => x.BranchId == id, ct)
            || await _db.ShiftNotes.AnyAsync(x => x.BranchId == id, ct)
            || await _db.Checklists.AnyAsync(x => x.BranchId == id, ct)
            || await _db.ChecklistRuns.AnyAsync(x => x.BranchId == id, ct)
            || await _db.ClockScreens.AnyAsync(x => x.BranchId == id, ct)
            || await _db.ScheduleTemplates.AnyAsync(x => x.BranchId == id, ct)
            || await _db.Announcements.AnyAsync(x => x.BranchId == id, ct)   // silinirse herkese açık duyuruya dönerdi
            || await _db.ShiftTrades.AnyAsync(x => x.BranchId == id, ct)
            || await _db.ShiftPulses.AnyAsync(x => x.BranchId == id, ct)
            || await _db.ShiftThanks.AnyAsync(x => x.BranchId == id, ct)
            || await _db.TipPools.AnyAsync(x => x.BranchId == id, ct)
            || await _db.LaborRuleReasons.AnyAsync(x => x.BranchId == id, ct)
            || await _db.TrainingCards.AnyAsync(x => x.BranchId == id, ct)
            || await _db.StockItems.AnyAsync(x => x.BranchId == id, ct)
            || await _db.Suppliers.AnyAsync(x => x.BranchId == id, ct)
            || await _db.DayCloses.AnyAsync(x => x.BranchId == id, ct);
}
