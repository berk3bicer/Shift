using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Overtime.Mine;

public record PayVisibilityDto(bool ShowPayToStaff);
public record GetPayVisibilityQuery() : IRequest<PayVisibilityDto>;
public record UpdatePayVisibilityCommand(bool ShowPayToStaff) : IRequest;

public class PayVisibilityHandlers : IRequestHandler<GetPayVisibilityQuery, PayVisibilityDto>, IRequestHandler<UpdatePayVisibilityCommand>
{
    private readonly IShiftDbContext _db;

    public PayVisibilityHandlers(IShiftDbContext db) => _db = db;

    public async Task<PayVisibilityDto> Handle(GetPayVisibilityQuery q, CancellationToken ct)
        => new((await _db.OvertimeSettings.FirstOrDefaultAsync(ct))?.ShowPayToStaff ?? true);

    public async Task Handle(UpdatePayVisibilityCommand r, CancellationToken ct)
    {
        var s = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (s is null) _db.OvertimeSettings.Add(s = new Domain.Entities.OvertimeSettings());
        else s.UpdatedAt = DateTime.UtcNow;
        s.ShowPayToStaff = r.ShowPayToStaff;
        await _db.SaveChangesAsync(ct);
    }
}
