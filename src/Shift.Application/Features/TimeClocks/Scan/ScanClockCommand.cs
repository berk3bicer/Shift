using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Scan;

// QR okutma: açık kaydı varsa ÇIKIŞ, yoksa GİRİŞ yapar. Personel tek hareketle okutur.
public record ScanClockCommand(Guid BranchId, string Token) : IRequest<ScanClockResult>;

// Action: "in" | "out"
public record ScanClockResult(string Action, DateTime At, bool IsLate, int? LateLeaveMinutes = null);

public class ScanClockHandler : IRequestHandler<ScanClockCommand, ScanClockResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IMediator _mediator;

    public ScanClockHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IMediator mediator)
    {
        _db = db;
        _currentUser = currentUser;
        _mediator = mediator;
    }

    public async Task<ScanClockResult> Handle(ScanClockCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        // QR 40 sn geçerli; sayfa yenileme/çift okutma aynı kodla ters işlem yapmasın:
        // son işlemden 30 sn geçmeden yeni tarama kabul edilmez.
        var now = Shift.Application.Common.Services.BusinessTime.Now();
        var last = await _db.TimeClocks.Where(t => t.UserId == userId)
            .OrderByDescending(t => t.CheckOutTime ?? t.CheckInTime)
            .Select(t => t.CheckOutTime ?? t.CheckInTime).FirstOrDefaultAsync(ct);
        if (last != default && (now - last).TotalSeconds < 30)
            throw new InvalidOperationException("Az önce işlem yaptın. Yarım dakika sonra tekrar dene.");

        var open = await _db.TimeClocks
            .FirstOrDefaultAsync(t => t.UserId == userId && t.CheckOutTime == null, ct);

        if (open is not null)
        {
            // Başka şubenin kodunu okutarak çıkış yapılamaz.
            if (open.BranchId != request.BranchId)
                throw new InvalidOperationException("Açık girişin başka bir şubede. Oradaki kodu okut.");
            var o = await _mediator.Send(new ClockOutCommand(request.Token), ct);
            return new ScanClockResult("out", o.CheckOutTime, false, o.LateLeaveMinutes);
        }

        var i = await _mediator.Send(
            new ClockInCommand(request.BranchId, ClockMethod.QR, request.Token), ct);
        return new ScanClockResult("in", i.CheckInTime, i.IsLate);
    }
}
