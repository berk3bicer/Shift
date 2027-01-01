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
        // Bitmiş vardiyanın talebine karar verilecek bir şey kalmaz; kuyruktan kendiliğinden düşer.
        var now = BusinessTime.Now();
        // Yalnız karar verebileceği talepler. En eski talep en üstte (FIFO) — PendingTimeOffHandler ile aynı desen.
        var items = await _db.ShiftSwaps
            .Where(s => s.Status == SwapStatus.Pending && s.Shift.EndTime > now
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
                s.CreatedAt)
            {
                Note = s.Note,
                PositionColor = s.Shift.Position.ColorCode,
                OfferedBy = s.Type == SwapType.Take && s.Shift.Status == ShiftStatus.UpForGrabs && s.Shift.User != null
                    ? s.Shift.User.FullName : null,
                OfferNote = s.Type == SwapType.Take && s.Shift.Status == ShiftStatus.UpForGrabs
                    ? _db.ShiftSwaps.Where(g => g.ShiftId == s.ShiftId && g.RequestedByUserId == s.Shift.UserId
                            && g.Type == SwapType.Give && g.Status == SwapStatus.Approved)
                        .OrderByDescending(g => g.CreatedAt).Select(g => g.Note).FirstOrDefault()
                    : null
            })
            .ToListAsync(ct);

        for (var i = 0; i < items.Count; i++)
        {
            if (items[i].Type != (int)SwapType.Take) continue;
            var x = items[i];
            var issues = await LaborCompliance.ForAssignmentAsync(_db, x.RequestedByUserId,
                [new PlannedShift(x.ShiftId, x.StartTime, x.EndTime)], null, ct);
            var warnings = new List<string>();
            // İlk ikisi onayı engeller: talep beklerken başka vardiya ya da izin yazılmış.
            if (await PersonAvailability.HasOtherShiftAsync(_db, x.RequestedByUserId, x.ShiftId, x.StartTime, x.EndTime, ct))
                warnings.Add("Bu saatlerde başka bir vardiyası var, onaylanamaz.");
            if (await PersonAvailability.OnLeaveAsync(_db, x.RequestedByUserId, x.StartTime, x.EndTime, ct))
                warnings.Add("Bu tarihte onaylı izni var, onaylanamaz.");
            if (await PersonAvailability.UnavailableAsync(_db, x.RequestedByUserId, x.StartTime, x.EndTime, ct))
                warnings.Add("Bu saatler için müsait olmadığını bildirmişti.");
            items[i] = x with { Warnings = [.. warnings, .. issues.Select(l => l.Message)] };
        }
        return items;
    }
}
