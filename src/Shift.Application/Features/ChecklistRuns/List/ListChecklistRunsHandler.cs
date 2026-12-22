using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.ChecklistRuns.List;

public class ListChecklistRunsHandler
    : IRequestHandler<ListChecklistRunsQuery, IReadOnlyList<ChecklistRunSummaryDto>>
{
    private readonly IShiftDbContext _db;

    public ListChecklistRunsHandler(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<ChecklistRunSummaryDto>> Handle(
        ListChecklistRunsQuery request, CancellationToken ct)
    {
        var query = _db.ChecklistRuns.Where(r => r.BranchId == request.BranchId);

        if (request.Type is { } type)
            query = query.Where(r => (int)r.Type == type);
        if (request.FromDate is { } from)
            query = query.Where(r => r.RunDate >= from);
        if (request.ToDate is { } to)
            query = query.Where(r => r.RunDate <= to);

        var rows = await query
            .OrderByDescending(r => r.RunDate).ThenBy(r => r.Type)
            .Select(r => new
            {
                r.Id, r.ChecklistName, r.Type, r.RunDate, r.CompletedAt, r.ChecklistId, r.BranchId,
                Done = r.Items.Count(i => i.IsChecked || i.IsSkipped), Total = r.Items.Count,
                Out = r.Items.Count(i => i.Value < i.Min || i.Value > i.Max)
            })
            .ToListAsync(ct);
        var plans = await ChecklistPlanner.ForRunsAsync(_db,
            rows.Select(r => (r.Id, r.ChecklistId, r.BranchId, r.RunDate)).ToList(), ct);
        return rows.Select(r => new ChecklistRunSummaryDto(r.Id, r.ChecklistName, (int)r.Type, r.RunDate, r.CompletedAt,
            r.Done, r.Total, r.ChecklistId, plans.GetValueOrDefault(r.Id)?.DueAt, r.Out)).ToList();
    }
}
