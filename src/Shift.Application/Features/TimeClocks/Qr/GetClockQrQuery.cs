using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.TimeClocks.Qr;

// Şubenin şu anki dönen kodu (yönetici ekranı yeniler).
public record GetClockQrQuery(Guid BranchId) : IRequest<ClockQrToken>;

public class GetClockQrHandler : IRequestHandler<GetClockQrQuery, ClockQrToken>
{
    private readonly IShiftDbContext _db;
    private readonly IClockQrService _qr;

    public GetClockQrHandler(IShiftDbContext db, IClockQrService qr)
    {
        _db = db;
        _qr = qr;
    }

    public async Task<ClockQrToken> Handle(GetClockQrQuery request, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == request.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        return _qr.Issue(request.BranchId);
    }
}
