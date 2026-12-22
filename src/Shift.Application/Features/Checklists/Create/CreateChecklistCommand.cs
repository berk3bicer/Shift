using MediatR;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Checklists.Create;

// Kontrol listesi ŞABLONU oluşturur. Tekrar günü seçilirse liste o günün vardiyasına
// kendiliğinden düşer (bkz. ChecklistPlanner); seçilmezse elle başlatılır.
public record CreateChecklistCommand(
    ChecklistType Type,
    string Name,
    IReadOnlyList<ChecklistItemInput> Items,     // sıra = liste sırası
    int Days = 0,
    Guid? BranchId = null,
    Guid? PositionId = null,
    TimeOnly? DueTime = null,
    bool NotifyMissed = true,
    bool InLogbook = false
) : IRequest<CreateChecklistResult>, IChecklistInput;

public record CreateChecklistResult(Guid ChecklistId);

public class CreateChecklistValidator : ChecklistInputValidator<CreateChecklistCommand>;
