using FluentValidation;
using MediatR;

namespace Shift.Application.Features.Shifts.PublishShift;

// Tek bir Draft vardiyayı Published'a geçirir.
// Id: hangi vardiya (URL'den gelir, controller set eder).
public record PublishShiftCommand(Guid Id, string? LaborReason = null) : IRequest<PublishShiftResult>;

public record PublishShiftResult(Guid Id, string Status);

public class PublishShiftValidator : AbstractValidator<PublishShiftCommand>
{
    public PublishShiftValidator()
    {
        RuleFor(x => x.LaborReason).MaximumLength(300).WithMessage("Gerekçe en çok 300 karakter olabilir.");
    }
}
