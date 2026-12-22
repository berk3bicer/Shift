using MediatR;

namespace Shift.Application.Features.Checklists.List;

// Şablonları listeler. Type verilirse o tür (sadece Açılış vb.); IncludeInactive false
// ise yalnız aktif şablonlar.
public record ListChecklistsQuery(
    int? Type,                  // ChecklistType (int); null = hepsi
    bool IncludeInactive = false
) : IRequest<IReadOnlyList<ChecklistDto>>;

// Şablon + maddeleri. Entity değil — DTO.
public record ChecklistDto(
    Guid Id,
    int Type,
    string Name,
    bool IsActive,
    IReadOnlyList<ChecklistItemDto> Items,
    int Days,
    Guid? BranchId,
    string? BranchName,
    Guid? PositionId,
    string? PositionName,
    TimeOnly? DueTime,
    bool NotifyMissed,
    bool InLogbook,
    bool CanEdit   // isteği yapan bu listeyi değiştirebilir mi (kural: AccessPolicy)
);

public record ChecklistItemDto(Guid Id, string Text, int SortOrder, int Kind, string? Unit, decimal? Min, decimal? Max);
