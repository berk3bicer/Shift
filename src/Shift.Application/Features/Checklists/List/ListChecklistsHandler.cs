using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Checklists.List;

public class ListChecklistsHandler
    : IRequestHandler<ListChecklistsQuery, IReadOnlyList<ChecklistDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListChecklistsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<ChecklistDto>> Handle(
        ListChecklistsQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var manager = me.Can(Permission.Checklists);
        var all = manager && await me.CoversAllAsync(_db, ct);
        var mine = me.BranchIds;

        // Tenant filtresi otomatik (hem şablon hem madde).
        var query = _db.Checklists.AsQueryable();

        if (request.Type is { } type)
            query = query.Where(c => (int)c.Type == type);

        if (!request.IncludeInactive)
            query = query.Where(c => c.IsActive);

        return await query
            .OrderBy(c => c.Type).ThenBy(c => c.Name)
            .Select(c => new ChecklistDto(
                c.Id,
                (int)c.Type,
                c.Name,
                c.IsActive,
                c.Items
                    .OrderBy(i => i.SortOrder)
                    .Select(i => new ChecklistItemDto(i.Id, i.Text, i.SortOrder, (int)i.Kind, i.Unit, i.Min, i.Max))
                    .ToList(),
                c.Days,
                c.BranchId,
                c.Branch != null ? c.Branch.Name : null,
                c.PositionId,
                c.Position != null ? c.Position.Name : null,
                c.DueTime,
                c.NotifyMissed,
                c.InLogbook,
                all || (manager && c.BranchId != null && mine.Contains(c.BranchId.Value))))
            .ToListAsync(ct);
    }
}
