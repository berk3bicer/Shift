using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Availabilities.List;

namespace Shift.Application.Features.Availabilities.Mine;

// Personelin KENDİ kayıtları; bekleyen ve reddedilenler dahil. UserId token'dan.
public record MyAvailabilitiesQuery() : IRequest<IReadOnlyList<AvailabilityDto>>;

public class MyAvailabilitiesHandler : IRequestHandler<MyAvailabilitiesQuery, IReadOnlyList<AvailabilityDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public MyAvailabilitiesHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<AvailabilityDto>> Handle(MyAvailabilitiesQuery request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        return await _db.Availabilities
            .Where(a => a.UserId == userId)
            .OrderBy(a => a.DayOfWeek).ThenBy(a => a.StartTime)
            .Select(a => new AvailabilityDto(
                a.Id, a.UserId, (int)a.DayOfWeek, a.StartTime, a.EndTime, a.Reason, (int)a.Status))
            .ToListAsync(ct);
    }
}
