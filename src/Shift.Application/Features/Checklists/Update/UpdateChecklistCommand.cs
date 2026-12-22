using MediatR;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Checklists.Update;

// Şablonu günceller; madde listesinin TAMAMINI değiştirir. Başlanmış ve geçmiş turlar etkilenmez,
// bugün açılıp henüz dokunulmamış tur yeni maddelerle yenilenir.
public record UpdateChecklistCommand(
    Guid Id,
    ChecklistType Type,
    string Name,
    IReadOnlyList<ChecklistItemInput> Items,
    int Days = 0,
    Guid? BranchId = null,
    Guid? PositionId = null,
    TimeOnly? DueTime = null,
    bool NotifyMissed = true,
    bool InLogbook = false
) : IRequest<Unit>, IChecklistInput;

public class UpdateChecklistValidator : ChecklistInputValidator<UpdateChecklistCommand>;
