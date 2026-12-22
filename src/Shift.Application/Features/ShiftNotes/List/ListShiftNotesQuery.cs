using MediatR;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.List;

// Bir şubenin defteri, yeni → eski. Tarih, başlık, cihaz/ürün ve metin filtreleri isteğe bağlıdır.
// OpenOnly: henüz hallolmamış arıza ve biten ürünler (gün geçse de kaybolmaz).
public record ListShiftNotesQuery(
    Guid BranchId,
    DateOnly? FromDate,
    DateOnly? ToDate,
    NoteCategory? Category = null,
    string? Search = null,
    string? Subject = null,
    bool OpenOnly = false
) : IRequest<IReadOnlyList<ShiftNoteDto>>;

public record ShiftNoteDto(
    Guid Id,
    Guid BranchId,
    DateOnly NoteDate,
    string Content,
    Guid? CreatedByUserId,
    string? CreatedByUserName,   // yazar silinmişse null
    DateTime CreatedAt,
    int Category,
    string? Subject,             // arızada cihaz, biten üründe ürün
    bool ManagersOnly,
    DateTime? ResolvedAt,
    string? ResolvedByName,
    NoteTaskDto? Task,           // nottan açılan görev
    bool ReadByMe,
    IReadOnlyList<string> Readers   // yazana ve kıdemli/yöneticilere dolu gelir
);

public record NoteTaskDto(Guid Id, string Title, int Status, string? Assignee, DateTime? DueDate);
