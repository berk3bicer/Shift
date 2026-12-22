using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Branches.List;

public class ListBranchesHandler : IRequestHandler<ListBranchesQuery, IReadOnlyList<BranchDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListBranchesHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<BranchDto>> Handle(ListBranchesQuery request, CancellationToken ct)
    {
        // Global query filter sayesinde otomatik olarak SADECE bu tenant'ın şubeleri gelir.
        // Elle "Where(b => b.TenantId == ...)" yazmaya gerek yok — filtre zaten ekliyor.
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var mine = me.BranchIds;
        return await _db.Branches
            .Where(b => me.IsOwner || mine.Contains(b.Id)) // sahip dışındakiler yalnız atandığı şubeler
            .OrderBy(b => b.Name)
            .Select(b => new BranchDto(
                b.Id, b.Name, b.Address, b.Latitude, b.Longitude, b.IsActive))
            .ToListAsync(ct);
    }
}