using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.List;

public class ListShiftNotesHandler
    : IRequestHandler<ListShiftNotesQuery, IReadOnlyList<ShiftNoteDto>>
{
    public const int MaxResults = 100;

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListShiftNotesHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<ShiftNoteDto>> Handle(
        ListShiftNotesQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var query = _db.ShiftNotes.VisibleTo(me).Where(n => n.BranchId == request.BranchId);

        if (request.FromDate is { } from)
            query = query.Where(n => n.NoteDate >= from);
        if (request.ToDate is { } to)
            query = query.Where(n => n.NoteDate <= to);
        if (request.Category is { } category)
            query = query.Where(n => n.Category == category);
        if (request.OpenOnly)
            query = query.Where(n => NoteRules.Tracked.Contains(n.Category) && n.ResolvedAt == null
                                  && (n.Task == null || n.Task.Status != TaskItemStatus.Done));

        // Metin araması Türkçe harf farkını yok saysın diye bellekte yapılır; önce yalnız kimlikler seçilir.
        var (search, subject) = (SearchText.Fold(request.Search), SearchText.Fold(request.Subject));
        if (search != "" || subject != "")
        {
            var words = search.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var ids = (await query.OrderByDescending(n => n.NoteDate).ThenByDescending(n => n.CreatedAt)
                    .Select(n => new { n.Id, n.Content, n.Subject, Author = n.CreatedByUser != null ? n.CreatedByUser.FullName : "" }).ToListAsync(ct))
                .Where(n => subject == "" || SearchText.Fold(n.Subject) == subject)
                .Where(n => words.Length == 0 || SearchText.Fold($"{n.Subject} {n.Content} {n.Author}") is var text && words.All(text.Contains))
                .Take(MaxResults).Select(n => n.Id).ToList();
            query = query.Where(n => ids.Contains(n.Id));
        }
        // Tarihsiz sorgu bütün geçmişi taşımasın; açık işler hiç kesilmez.
        else if (request.FromDate is null && !request.OpenOnly)
        {
            var ids = await query.OrderByDescending(n => n.NoteDate).ThenByDescending(n => n.CreatedAt)
                .Take(MaxResults).Select(n => n.Id).ToListAsync(ct);
            query = query.Where(n => ids.Contains(n.Id));
        }

        // Yeni → eski: önce operasyonel gün, sonra yazılma anı (aynı gün içi sıra).
        var rows = await query
            .OrderByDescending(n => n.NoteDate)
            .ThenByDescending(n => n.CreatedAt)
            .Select(n => new
            {
                n.Id, n.BranchId, n.NoteDate, n.Content, n.CreatedByUserId, n.CreatedAt, n.Category, n.Subject, n.ManagersOnly, n.ResolvedAt,
                Author = n.CreatedByUser != null ? n.CreatedByUser.FullName : null,
                ResolvedBy = n.ResolvedByUser != null ? n.ResolvedByUser.FullName : null,
                Task = n.Task == null ? null : new NoteTaskDto(n.Task.Id, n.Task.Title, (int)n.Task.Status,
                    n.Task.AssignedUser != null ? n.Task.AssignedUser.FullName
                        : n.Task.AssignedPosition != null ? n.Task.AssignedPosition.Name : null, n.Task.DueDate)
            })
            .ToListAsync(ct);

        var noteIds = rows.Select(r => r.Id).ToList();
        var reads = (await _db.ShiftNoteReads.Where(r => noteIds.Contains(r.ShiftNoteId)).OrderBy(r => r.CreatedAt)
            .Select(r => new { r.ShiftNoteId, r.UserId, r.User.FullName }).ToListAsync(ct)).ToLookup(r => r.ShiftNoteId);

        return rows.Select(n =>
        {
            var mine = n.CreatedByUserId == me.UserId;
            return new ShiftNoteDto(n.Id, n.BranchId, n.NoteDate, n.Content, n.CreatedByUserId, n.Author, n.CreatedAt,
                (int)n.Category, n.Subject, n.ManagersOnly, n.ResolvedAt, n.ResolvedBy, n.Task,
                mine || reads[n.Id].Any(r => r.UserId == me.UserId),
                mine || me.AtLeast(RoleType.AssistantManager) || me.Can(Permission.ManagerNotes) ? reads[n.Id].Select(r => r.FullName).ToList() : []);
        }).ToList();
    }
}
