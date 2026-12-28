using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool.Mine;

// Havuza bıraktığım, henüz kimsenin almadığı vardiyalar (yönetici onayı bekleyenler dahil).
// Havuz listesinden ayrı: o liste pozisyona göre süzülür ve onay bekleyeni göstermez.
public record MyPoolOffersQuery() : IRequest<IReadOnlyList<MyPoolOfferDto>>;

public record MyPoolOfferDto(
    Guid ShiftId,
    string BranchName,
    string PositionName,
    DateTime StartTime,
    DateTime EndTime,
    bool AwaitingApproval,
    string? Note,
    string? PositionColor
);

public class MyPoolOffersHandler : IRequestHandler<MyPoolOffersQuery, IReadOnlyList<MyPoolOfferDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public MyPoolOffersHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<MyPoolOfferDto>> Handle(MyPoolOffersQuery request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        return await _db.Shifts
            .Where(s => s.UserId == userId
                     && (s.Status == ShiftStatus.UpForGrabs
                         || (s.Status == ShiftStatus.Published && _db.ShiftSwaps.Any(w =>
                                w.ShiftId == s.Id && w.RequestedByUserId == userId
                                && w.Type == SwapType.Give && w.Status == SwapStatus.Pending))))
            .OrderBy(s => s.StartTime)
            .Select(s => new MyPoolOfferDto(
                s.Id, s.Branch.Name, s.Position.Name, s.StartTime, s.EndTime,
                s.Status == ShiftStatus.Published,
                _db.ShiftSwaps.Where(w => w.ShiftId == s.Id && w.RequestedByUserId == userId && w.Type == SwapType.Give
                        && (w.Status == SwapStatus.Pending || w.Status == SwapStatus.Approved))
                    .OrderByDescending(w => w.CreatedAt).Select(w => w.Note).FirstOrDefault(),
                s.Position.ColorCode))
            .ToListAsync(ct);
    }
}
