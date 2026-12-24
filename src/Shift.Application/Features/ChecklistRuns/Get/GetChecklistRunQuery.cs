using MediatR;

namespace Shift.Application.Features.ChecklistRuns.Get;

// Tek çalıştırmanın tam detayı (maddeleri + kim/ne zaman işaretledi). Yönetici raporu.
public record GetChecklistRunQuery(Guid RunId) : IRequest<ChecklistRunDto?>;

public record ChecklistRunDto(
    Guid Id,
    Guid BranchId,
    Guid ChecklistId,
    string ChecklistName,
    int Type,
    DateOnly RunDate,
    // Çalıştırmanın başlatıldığı an (CreatedAt). Saat-of-day gösterimi için — runDate
    // sadece günü taşır. Salt-okuma projeksiyon (yeni kolon yok).
    DateTime StartedAt,
    Guid? StartedByUserId,
    string? StartedByUserName,
    DateTime? CompletedAt,
    Guid? CompletedByUserId,
    string? CompletedByUserName,
    int CheckedCount,
    int TotalCount,
    IReadOnlyList<ChecklistRunItemDto> Items,
    DateTime? DueAt,                        // vardiyaya bağlı değilse null
    IReadOnlyList<ChecklistAssigneeDto> Assignees
);

public record ChecklistAssigneeDto(Guid UserId, string FullName);

public record ChecklistRunItemDto(
    Guid Id,
    string Text,
    int SortOrder,
    bool IsChecked,
    Guid? CheckedByUserId,
    string? CheckedByUserName,
    DateTime? CheckedAt,
    string? Note,
    // Bu maddeye iliştirilmiş kanıt fotoğrafları (presigned indirme URL'li). Polimorfik
    // Attachment'tan (OwnerType=ChecklistRunItem, OwnerId=item.Id) okunur → reload'da kalıcı.
    IReadOnlyList<ChecklistItemAttachmentDto> Attachments,
    int Kind,
    string? Unit,
    decimal? Value,
    bool IsSkipped,
    decimal? Min,
    decimal? Max,
    IReadOnlyList<ChecklistReadingDto> Readings,   // sayı maddesinin bütün ölçümleri, eskiden yeniye
    string? Comment,                               // personelin notu; Note ise "yapılamadı" nedeni
    string? CommentByUserName
);

public record ChecklistReadingDto(decimal Value, bool IsOut, string? Correction, string? ByName, DateTime At);

// Run item'a iliştirilmiş tek dosya (kanıt fotoğrafı) — FE görüntülemesi için minimal.
public record ChecklistItemAttachmentDto(
    Guid Id,
    string? FileName,
    string? ContentType,
    string DownloadUrl       // presigned GET (süreli)
);
