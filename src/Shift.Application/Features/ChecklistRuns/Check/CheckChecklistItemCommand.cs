using FluentValidation;
using MediatR;

namespace Shift.Application.Features.ChecklistRuns.Check;

// Bir maddeyi işaretler, işaretini kaldırır ya da nedeni yazılarak atlar ("makine bozuk").
// Value: sayı maddesinde ölçülen değer. Hepsi işaretlenince/atlanınca tur kendiliğinden tamamlanır.
public record CheckChecklistItemCommand(
    Guid RunId,
    Guid ItemId,
    bool IsChecked,
    string? Note,
    decimal? Value = null,
    bool Skip = false
) : IRequest<CheckChecklistItemResult>;

// Pano/rapor için anlık özet: kaç madde bitti (atlananlar dahil), hepsi bitti mi.
public record CheckChecklistItemResult(
    Guid RunId,
    int CheckedCount,
    int TotalCount,
    bool IsCompleted
);

public class CheckChecklistItemValidator : AbstractValidator<CheckChecklistItemCommand>
{
    public CheckChecklistItemValidator()
    {
        RuleFor(x => x.Skip).Must((x, skip) => !(skip && x.IsChecked)).WithMessage("Madde hem yapıldı hem atlandı olamaz.");
        RuleFor(x => x.Note).NotEmpty().When(x => x.Skip).WithMessage("Neden yapılamadığını kısaca yaz.");
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
        RuleFor(x => x.Value).InclusiveBetween(-9_999_999m, 9_999_999m).WithMessage("Değer çok büyük.");
    }
}
