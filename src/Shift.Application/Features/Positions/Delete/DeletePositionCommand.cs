using MediatR;
using Shift.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Positions.Delete;

// Hiç kullanılmamış pozisyon silinir. Geçmişte (ya da bir listede/şablonda) izi olan kullanımdan kalkar.
public record DeletePositionCommand(Guid Id) : IRequest<DeletePositionResult>;

// Deleted false: kayıt duruyor, IsActive kapandı.
public record DeletePositionResult(bool Deleted);

public class DeletePositionHandler : IRequestHandler<DeletePositionCommand, DeletePositionResult>
{
    private readonly IShiftDbContext _db;

    public DeletePositionHandler(IShiftDbContext db) => _db = db;

    public async Task<DeletePositionResult> Handle(DeletePositionCommand request, CancellationToken ct)
    {
        var position = await _db.Positions.FirstOrDefaultAsync(p => p.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Pozisyon bulunamadı.");
        var id = position.Id;

        var people = await _db.Users.Where(UserStates.ActiveOrPending).CountAsync(u => u.PositionId == id, ct);
        if (people > 0)
            throw new InvalidOperationException($"Bu pozisyonda {people} kişi var. Önce onların pozisyonunu değiştir.");
        var now = BusinessTime.Now();
        var ahead = await _db.Shifts.CountAsync(s => s.PositionId == id && s.EndTime > now, ct);
        if (ahead > 0)
            throw new InvalidOperationException($"Bu pozisyonda ileri tarihli {ahead} vardiya var. Önce onların pozisyonunu değiştir ya da sil.");

        var used = await _db.Users.AnyAsync(u => u.PositionId == id, ct)
            || await _db.Shifts.AnyAsync(s => s.PositionId == id, ct)
            || await _db.Tasks.AnyAsync(t => t.AssignedPositionId == id, ct)
            || await _db.FavoriteTasks.AnyAsync(f => f.AssignedPositionId == id, ct)
            || await _db.Checklists.AnyAsync(c => c.PositionId == id, ct)
            || await _db.TrainingCards.AnyAsync(c => c.PositionId == id, ct)
            || await _db.DocumentTypes.AnyAsync(d => d.PositionId == id, ct)
            || await _db.ScheduleTemplateItems.AnyAsync(i => i.PositionId == id, ct);
        if (used)
        {
            position.IsActive = false;
            position.UpdatedAt = DateTime.UtcNow;
        }
        else _db.Positions.Remove(position);
        await _db.SaveChangesAsync(ct);
        return new DeletePositionResult(!used);
    }
}
