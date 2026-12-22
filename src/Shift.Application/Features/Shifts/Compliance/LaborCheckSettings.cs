using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.Compliance;

// Kanun denetiminin sıkılığı: işletme sahibi belirler, çizelge yönetenler görür.
public record LaborCheckSettingsDto(int Mode, int ToleranceMinutes, IReadOnlyList<int> DisabledRules);
public record GetLaborCheckSettingsQuery() : IRequest<LaborCheckSettingsDto>;
public record UpdateLaborCheckSettingsCommand(int Mode, int ToleranceMinutes, IReadOnlyList<int> DisabledRules) : IRequest;

public class UpdateLaborCheckSettingsValidator : AbstractValidator<UpdateLaborCheckSettingsCommand>
{
    public UpdateLaborCheckSettingsValidator()
    {
        RuleFor(x => x.Mode).Must(m => Enum.IsDefined((LaborCheckMode)m)).WithMessage("Geçersiz denetim seçimi.");
        RuleFor(x => x.ToleranceMinutes).InclusiveBetween(0, 120).WithMessage("Esneklik payı 0-120 dakika arasında olmalı.");
        RuleFor(x => x.DisabledRules).NotNull();
        RuleForEach(x => x.DisabledRules)
            .Must(r => Enum.IsDefined((LaborRule)r) && r != (int)LaborRule.WeeklyHours).WithMessage("Geçersiz kural.");
    }
}

public class LaborCheckSettingsHandlers :
    IRequestHandler<GetLaborCheckSettingsQuery, LaborCheckSettingsDto>,
    IRequestHandler<UpdateLaborCheckSettingsCommand>
{
    private readonly IShiftDbContext _db;

    public LaborCheckSettingsHandlers(IShiftDbContext db) => _db = db;

    public async Task<LaborCheckSettingsDto> Handle(GetLaborCheckSettingsQuery q, CancellationToken ct)
    {
        var s = await _db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Domain.Entities.OvertimeSettings();
        return new((int)s.LaborCheckMode, s.LaborToleranceMinutes,
            Enum.GetValues<LaborRule>().Where(r => LaborCompliance.IsDisabled(s, r)).Select(r => (int)r).ToList());
    }

    public async Task Handle(UpdateLaborCheckSettingsCommand r, CancellationToken ct)
    {
        var s = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (s is null) _db.OvertimeSettings.Add(s = new Domain.Entities.OvertimeSettings());
        else s.UpdatedAt = DateTime.UtcNow;
        s.LaborCheckMode = (LaborCheckMode)r.Mode;
        s.LaborToleranceMinutes = r.ToleranceMinutes;
        s.DisabledLaborRules = r.DisabledRules.Aggregate(0, (mask, rule) => mask | 1 << rule);
        await _db.SaveChangesAsync(ct);
    }
}
