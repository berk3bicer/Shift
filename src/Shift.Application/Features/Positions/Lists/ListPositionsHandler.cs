using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Positions.List;

public class ListPositionsHandler : IRequestHandler<ListPositionsQuery, IReadOnlyList<PositionDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListPositionsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<PositionDto>> Handle(ListPositionsQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var seesRates = me.AtLeast(RoleType.Manager); // kıdemli ücretleri görmez
        return await _db.Positions
            .OrderBy(p => p.Name)
            .Select(p => new PositionDto(
                p.Id, p.Name, p.ColorCode, seesRates ? p.HourlyRate : null, p.IsActive))
            .ToListAsync(ct);
    }
}