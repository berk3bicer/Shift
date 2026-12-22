using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Shifts.PublishWeek;

// Hafta başlamadan kaç gün önce "plan yayınlanmadı" hatırlatılsın (0 = kapalı). Sahip seçer.
public record PublishReminderDto(int Days);
public record GetPublishReminderQuery() : IRequest<PublishReminderDto>;
public record UpdatePublishReminderCommand(int Days) : IRequest;

public class UpdatePublishReminderValidator : AbstractValidator<UpdatePublishReminderCommand>
{
    public UpdatePublishReminderValidator()
        => RuleFor(x => x.Days).Must(d => d is 0 or 3 or 7 or 14).WithMessage("Hatırlatma 3, 7 ya da 14 gün önce olabilir.");
}

public class PublishReminderHandlers : IRequestHandler<GetPublishReminderQuery, PublishReminderDto>, IRequestHandler<UpdatePublishReminderCommand>
{
    private readonly IShiftDbContext _db;

    public PublishReminderHandlers(IShiftDbContext db) => _db = db;

    public async Task<PublishReminderDto> Handle(GetPublishReminderQuery q, CancellationToken ct)
        => new((await _db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Domain.Entities.OvertimeSettings()).PublishReminderDays);

    public async Task Handle(UpdatePublishReminderCommand r, CancellationToken ct)
    {
        var s = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (s is null) _db.OvertimeSettings.Add(s = new Domain.Entities.OvertimeSettings());
        else s.UpdatedAt = DateTime.UtcNow;
        s.PublishReminderDays = r.Days;
        await _db.SaveChangesAsync(ct);
    }
}
