using FluentValidation;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.ClockIn;

public class ClockInValidator : AbstractValidator<ClockInCommand>
{
    public ClockInValidator()
    {
        RuleFor(x => x.BranchId)
            .NotEmpty().WithMessage("Şube belirtilmeli.");

        // Screen'i kodun kendisi, Added'i yönetici yazar; istemci söyleyemez.
        RuleFor(x => x.Method)
            .Must(m => m is ClockMethod.QR or ClockMethod.Manual or ClockMethod.Request)
            .WithMessage("Geçersiz giriş yöntemi.");

        RuleFor(x => x.Note).MaximumLength(ClockRequests.NoteLength)
            .WithMessage($"Not en fazla {ClockRequests.NoteLength} karakter olabilir.");
    }
}
