using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.Read;

// "Okudum": ekranda görünen notları okundu işaretler. Kimlikler istemciden gelir ki düğmeye basılırken
// araya düşen, görülmemiş not okunmuş sayılmasın. Göremediği, kendi yazdığı ya da okuduğu not atlanır.
public record ReadShiftNotesCommand(Guid BranchId, List<Guid> NoteIds) : IRequest<Unit>;

public class ReadShiftNotesValidator : AbstractValidator<ReadShiftNotesCommand>
{
    public ReadShiftNotesValidator()
        => RuleFor(x => x.NoteIds).Must(i => i is { Count: > 0 and <= 500 }).WithMessage("Okunacak not yok.");
}

public class ReadShiftNotesHandler : IRequestHandler<ReadShiftNotesCommand, Unit>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ReadShiftNotesHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<Unit> Handle(ReadShiftNotesCommand request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var ids = await _db.ShiftNotes.VisibleTo(me)
            .Where(n => n.BranchId == request.BranchId && request.NoteIds.Contains(n.Id) && n.CreatedByUserId != me.UserId
                     && !_db.ShiftNoteReads.Any(r => r.ShiftNoteId == n.Id && r.UserId == me.UserId))
            .Select(n => n.Id).ToListAsync(ct);
        _db.ShiftNoteReads.AddRange(ids.Select(id => new ShiftNoteRead { ShiftNoteId = id, UserId = me.UserId }));
        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
