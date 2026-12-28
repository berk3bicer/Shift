using FluentValidation;

namespace Shift.Application.Features.ShiftPool.Give;

public class GiveShiftValidator : AbstractValidator<GiveShiftCommand>
{
    public GiveShiftValidator()
    {
        // Ölçülen kırpılmış hâldir; kayda da o yazılır.
        RuleFor(x => x.Note)
            .Cascade(CascadeMode.Stop)
            .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Neden bıraktığını kısaca yaz.")
            .Must(n => n!.Trim().Length <= 300).WithMessage("Açıklama en fazla 300 karakter olabilir.");
    }
}
