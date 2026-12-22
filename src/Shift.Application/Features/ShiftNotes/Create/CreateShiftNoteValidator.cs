using FluentValidation;

namespace Shift.Application.Features.ShiftNotes.Create;

public class CreateShiftNoteValidator : AbstractValidator<CreateShiftNoteCommand>
{
    public CreateShiftNoteValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.Category).IsInEnum();

        // "Biten ürün: karamel şurubu" kendi başına yeterlidir, ayrıca cümle istenmez.
        RuleFor(x => x.Content)
            .Must((x, c) => !string.IsNullOrWhiteSpace(c)
                || NoteRules.Tracked.Contains(x.Category) && !string.IsNullOrWhiteSpace(x.Subject))
            .WithMessage("Not içeriği boş olamaz.")
            .MaximumLength(2000).WithMessage("Not en çok 2000 karakter olabilir.");
        RuleFor(x => x.Subject).MaximumLength(80).WithMessage("Cihaz ya da ürün adı en çok 80 karakter olabilir.");
    }
}
