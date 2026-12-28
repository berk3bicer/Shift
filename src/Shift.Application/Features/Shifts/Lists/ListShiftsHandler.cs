using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.List;

public class ListShiftsHandler : IRequestHandler<ListShiftsQuery, IReadOnlyList<ShiftDto>>
{
    private readonly IShiftDbContext _db;

    private readonly ICurrentUserProvider _currentUser;

    public ListShiftsHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<ShiftDto>> Handle(ListShiftsQuery request, CancellationToken ct)
    {
        // Tenant filtresi otomatik. Burada ek olarak şube + tarih aralığı kesişimi filtreliyoruz.
        // Kesişim kuralı: vardiya, aralık bitmeden başlıyor VE aralık başladıktan sonra bitiyor.
        var shifts = await _db.Shifts
            .Where(s => s.BranchId == request.BranchId
                     && s.StartTime < request.RangeEnd
                     && s.EndTime > request.RangeStart)
            .OrderBy(s => s.StartTime)
            .Select(s => new ShiftDto(
                s.Id,
                s.BranchId,
                s.UserId,
                s.User != null ? s.User.FullName : null,
                s.PositionId,
                s.Position.Name,
                s.Position.ColorCode,
                s.StartTime,
                s.EndTime,
                (int)s.Status,
                s.Notes))
            .ToListAsync(ct);

        await AddPoolNotesAsync(shifts, ct);
        return shifts;
    }

    // Bırakma açıklaması yalnız vardiya taleplerine bakanlara. Tek sorgu, yalnız havuzdaki vardiyalar için.
    private async Task AddPoolNotesAsync(List<ShiftDto> shifts, CancellationToken ct)
    {
        var offered = shifts.Where(s => s.Status == (int)ShiftStatus.UpForGrabs && s.UserId != null)
            .Select(s => s.Id).ToList();
        if (offered.Count == 0) return;
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        if (!me.IsOwner && !me.Can(Permission.ShiftRequests)) return;

        var gives = await _db.ShiftSwaps
            .Where(w => offered.Contains(w.ShiftId) && w.Type == SwapType.Give && w.Status == SwapStatus.Approved)
            .OrderByDescending(w => w.CreatedAt)
            .Select(w => new { w.ShiftId, w.RequestedByUserId, w.Note })
            .ToListAsync(ct);
        for (var i = 0; i < shifts.Count; i++)
        {
            var s = shifts[i];
            // Önceki sahibin eski açıklaması karışmasın.
            var give = gives.FirstOrDefault(w => w.ShiftId == s.Id && w.RequestedByUserId == s.UserId);
            if (s.Status == (int)ShiftStatus.UpForGrabs && give is not null) shifts[i] = s with { PoolNote = give.Note };
        }
    }
}
