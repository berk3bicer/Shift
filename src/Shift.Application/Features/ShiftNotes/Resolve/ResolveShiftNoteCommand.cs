using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.ShiftNotes.Resolve;

// Arıza giderildi ya da ürün geldi. Yanlış basılırsa geri alınır (Resolved = false).
public record ResolveShiftNoteCommand(Guid Id, bool Resolved) : IRequest<Unit>;

public class ResolveShiftNoteHandler : IRequestHandler<ResolveShiftNoteCommand, Unit>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ResolveShiftNoteHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<Unit> Handle(ResolveShiftNoteCommand request, CancellationToken ct)
    {
        var note = await _db.ShiftNotes.FirstOrDefaultAsync(n => n.Id == request.Id, ct)
            ?? throw new InvalidOperationException("Not bulunamadı.");
        if (!NoteRules.Tracked.Contains(note.Category))
            throw new InvalidOperationException("Yalnız arıza ve biten ürün notu halloldu diye işaretlenir.");
        if (request.Resolved == (note.ResolvedAt is not null)) return Unit.Value;   // ilk işaretleyen kayıtta kalır
        note.ResolvedAt = request.Resolved ? DateTime.UtcNow : null;
        note.ResolvedByUserId = request.Resolved ? _currentUser.GetUserId() : null;
        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
