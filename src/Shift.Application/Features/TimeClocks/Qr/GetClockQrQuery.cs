using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.TimeClocks.Qr;

// Şubenin şu anki dönen kodu, panelden açılmış hâli. Açan kişi kodun içinde imzalı durur.
public record GetClockQrQuery(Guid BranchId) : IRequest<ClockQrToken>;

public class GetClockQrHandler(IShiftDbContext db, IClockQrService qr, ICurrentUserProvider currentUser)
    : IRequestHandler<GetClockQrQuery, ClockQrToken>
{
    public async Task<ClockQrToken> Handle(GetClockQrQuery request, CancellationToken ct)
    {
        if (!await db.Branches.AnyAsync(b => b.Id == request.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        return qr.Issue(request.BranchId, currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı."));
    }
}
