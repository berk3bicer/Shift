using FluentValidation;
using MediatR;

namespace Shift.Application.Features.Tasks.Delete;

// Panodan toplu silme: yalnız bu şubenin TAMAMLANMIŞ görevleri. Silinen sayısı döner.
public record DeleteDoneTasksCommand(Guid BranchId, IReadOnlyList<Guid> Ids) : IRequest<int>;

public class DeleteDoneTasksValidator : AbstractValidator<DeleteDoneTasksCommand>
{
    public DeleteDoneTasksValidator() =>
        RuleFor(x => x.Ids).NotEmpty().WithMessage("Silinecek görevi seç.")
            .Must(ids => ids is null || ids.Count <= 2000).WithMessage("Tek seferde en çok 2000 görev silinebilir.");
}
