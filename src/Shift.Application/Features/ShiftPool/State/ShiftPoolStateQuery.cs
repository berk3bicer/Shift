using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;
using Entities = Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool.State;

// Personelin ekranı için havuzun durumu: kapalı mı, onay gerekiyor mu. Ayar ucu yöneticiye özeldir.
public record ShiftPoolStateQuery() : IRequest<ShiftPoolStateDto>;

public record ShiftPoolStateDto(bool Closed, bool NeedsApproval);

public class ShiftPoolStateHandler : IRequestHandler<ShiftPoolStateQuery, ShiftPoolStateDto>
{
    private readonly IShiftDbContext _db;

    public ShiftPoolStateHandler(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<ShiftPoolStateDto> Handle(ShiftPoolStateQuery request, CancellationToken ct)
    {
        var settings = await _db.ShiftPoolSettings.FirstOrDefaultAsync(ct) ?? new Entities.ShiftPoolSettings();
        return new ShiftPoolStateDto(settings.ApprovalMode == PoolApprovalMode.Closed,
            settings.ApprovalMode == PoolApprovalMode.ApprovalRequired);
    }
}
