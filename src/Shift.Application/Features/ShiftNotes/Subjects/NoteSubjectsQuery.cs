using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.Subjects;

// Defterde adı geçen cihazlar ya da ürünler: kaç kez, en son ne zaman, şu an açık mı.
public record NoteSubjectsQuery(Guid BranchId, NoteCategory Category) : IRequest<IReadOnlyList<NoteSubjectDto>>;

public record NoteSubjectDto(string Subject, int Count, DateOnly LastDate, bool IsOpen);

public class NoteSubjectsHandler : IRequestHandler<NoteSubjectsQuery, IReadOnlyList<NoteSubjectDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public NoteSubjectsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<NoteSubjectDto>> Handle(NoteSubjectsQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var rows = await _db.ShiftNotes.VisibleTo(me)
            .Where(n => n.BranchId == request.BranchId && n.Category == request.Category && n.Subject != null)
            .OrderByDescending(n => n.NoteDate).ThenByDescending(n => n.CreatedAt)
            .Select(n => new { Subject = n.Subject!, n.NoteDate, Open = n.ResolvedAt == null && (n.Task == null || n.Task.Status != TaskItemStatus.Done) })
            .ToListAsync(ct);
        // Aynı ad farklı yazılmış olabilir ("ogutucu"); en çok kullanılan, eşitse Türkçe harfli yazılış gösterilir.
        return rows.GroupBy(r => SearchText.Fold(r.Subject))
            .Select(g => new NoteSubjectDto(
                g.GroupBy(r => r.Subject).OrderByDescending(s => s.Count()).ThenByDescending(s => s.Key.Count(c => c > 127)).First().Key,
                 g.Count(), g.First().NoteDate, g.Any(r => r.Open)))
            .OrderByDescending(s => s.Count).ThenByDescending(s => s.LastDate).ToList();
    }
}
