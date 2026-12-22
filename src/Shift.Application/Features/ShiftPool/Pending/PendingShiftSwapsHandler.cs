using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool.Pending;

public class PendingShiftSwapsHandler
    : IRequestHandler<PendingShiftSwapsQuery, IReadOnlyList<PendingShiftSwapDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public PendingShiftSwapsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<PendingShiftSwapDto>> Handle(
        PendingShiftSwapsQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var mine = me.BranchIds;
        var subordinates = me.SubordinateIds(_db);
        // Yalnız karar verebileceği talepler. En eski talep en üstte (FIFO) — PendingTimeOffHandler ile aynı desen.
        var items = await _db.ShiftSwaps
            .Where(s => s.Status == SwapStatus.Pending
                     && (me.IsOwner || mine.Contains(s.Shift.BranchId))
                     && subordinates.Contains(s.RequestedByUserId))
            .OrderBy(s => s.CreatedAt)
            .Select(s => new PendingShiftSwapDto(
                s.Id,
                (int)s.Type,
                s.ShiftId,
                s.Shift.BranchId,
                s.Shift.Branch.Name,
                s.Shift.PositionId,
                s.Shift.Position.Name,
                s.Shift.StartTime,
                s.Shift.EndTime,
                s.RequestedByUserId,
                s.RequestedByUser.FullName,
                s.CreatedAt))
            .ToListAsync(ct);

        for (var i = 0; i < items.Count; i++)
        {
            if (items[i].Type != (int)SwapType.Take) continue;
            var x = items[i];
            var issues = await LaborCompliance.ForAssignmentAsync(_db, x.RequestedByUserId,
                [new PlannedShift(x.ShiftId, x.StartTime, x.EndTime)], null, ct);
            items[i] = x with { Warnings = issues.Select(l => l.Message).ToList() };
        }
        return items;
    }
}
