using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Shifts.CommonTimes;

// Şubede Before'dan önceki 28 günde pozisyon başına en çok kullanılan saatler.
public record CommonShiftTimesQuery(Guid BranchId, DateOnly Before) : IRequest<IReadOnlyList<CommonShiftTime>>;

public record CommonShiftTime(Guid PositionId, string Start, string End, int Count);

public class CommonShiftTimesHandler(IShiftDbContext db)
    : IRequestHandler<CommonShiftTimesQuery, IReadOnlyList<CommonShiftTime>>
{
    public async Task<IReadOnlyList<CommonShiftTime>> Handle(CommonShiftTimesQuery request, CancellationToken ct)
    {
        var to = request.Before.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var from = to.AddDays(-28);
        var rows = await db.Shifts
            .Where(s => s.BranchId == request.BranchId && s.StartTime >= from && s.StartTime < to)
            .Select(s => new { s.PositionId, s.StartTime, s.EndTime })
            .ToListAsync(ct);

        return rows
            .GroupBy(s => (s.PositionId, Start: s.StartTime.ToString("HH':'mm"), End: s.EndTime.ToString("HH':'mm")))
            .Select(g => new CommonShiftTime(g.Key.PositionId, g.Key.Start, g.Key.End, g.Count()))
            .OrderByDescending(t => t.Count).ThenBy(t => t.Start).ThenBy(t => t.End)
            .ToList();
    }
}
