using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.ChecklistRuns.Mine;

// Vardiyam gereği bana düşen, henüz bitmemiş listeler (personel ana ekranı).
public record MyChecklistsQuery : IRequest<IReadOnlyList<MyChecklistDto>>;

public record MyChecklistDto(Guid RunId, string Name, int Type, string BranchName, DateTime DueAt, int Done, int Total);

public class MyChecklistsHandler : IRequestHandler<MyChecklistsQuery, IReadOnlyList<MyChecklistDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public MyChecklistsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<MyChecklistDto>> Handle(MyChecklistsQuery request, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        var now = BusinessTime.Now();
        var today = DateOnly.FromDateTime(now);
        // Kapanış gece yarısını geçebilir: sabaha kadar dünün listesi de görünür.
        var from = TimeOnly.FromDateTime(now) < ChecklistPlanner.DayTurn ? today.AddDays(-1) : today;
        var runs = await _db.ChecklistRuns
            .Where(r => r.CompletedAt == null && r.RunDate >= from && r.RunDate <= today)
            .Select(r => new
            {
                r.Id, r.ChecklistId, r.BranchId, r.RunDate, r.ChecklistName, r.Type, BranchName = r.Branch.Name,
                Done = r.Items.Count(i => i.IsChecked || i.IsSkipped), Total = r.Items.Count
            }).ToListAsync(ct);
        var plans = await ChecklistPlanner.ForRunsAsync(_db,
            runs.Select(r => (r.Id, r.ChecklistId, r.BranchId, r.RunDate)).ToList(), ct);
        return runs.Where(r => plans.TryGetValue(r.Id, out var p) && p.Assignees.Any(a => a.UserId == me))
            .Select(r => new MyChecklistDto(r.Id, r.ChecklistName, (int)r.Type, r.BranchName, plans[r.Id].DueAt, r.Done, r.Total))
            .OrderBy(r => r.DueAt).ToList();
    }
}
