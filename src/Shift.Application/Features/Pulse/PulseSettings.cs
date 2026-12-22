using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Pulse;

public record PulseSettingsDto(bool PulseEnabled, bool ThanksReminder);
public record GetPulseSettingsQuery() : IRequest<PulseSettingsDto>;
public record UpdatePulseSettingsCommand(bool PulseEnabled, bool ThanksReminder) : IRequest;

public class PulseSettingsHandlers : IRequestHandler<GetPulseSettingsQuery, PulseSettingsDto>, IRequestHandler<UpdatePulseSettingsCommand>
{
    private readonly IShiftDbContext _db;

    public PulseSettingsHandlers(IShiftDbContext db) => _db = db;

    public async Task<PulseSettingsDto> Handle(GetPulseSettingsQuery q, CancellationToken ct)
    {
        var s = await _db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Domain.Entities.OvertimeSettings();
        return new(s.PulseEnabled, s.ThanksReminder);
    }

    public async Task Handle(UpdatePulseSettingsCommand r, CancellationToken ct)
    {
        var s = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (s is null) _db.OvertimeSettings.Add(s = new Domain.Entities.OvertimeSettings());
        else s.UpdatedAt = DateTime.UtcNow;
        (s.PulseEnabled, s.ThanksReminder) = (r.PulseEnabled, r.ThanksReminder);
        await _db.SaveChangesAsync(ct);
    }
}
