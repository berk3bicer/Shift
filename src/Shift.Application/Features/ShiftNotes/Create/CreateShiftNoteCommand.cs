using MediatR;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.Create;

// Vardiya notu bırakır. NoteDate verilmezse süren vardiyanın günü, yoksa bugün. Yazar token'dan.
public record CreateShiftNoteCommand(
    Guid BranchId,
    DateOnly? NoteDate,
    string? Content,
    NoteCategory Category = NoteCategory.Handover,
    string? Subject = null,        // arızada cihaz, biten üründe ürün
    bool ManagersOnly = false      // yalnız yöneticiler ve yazan görür
) : IRequest<CreateShiftNoteResult>;

public record CreateShiftNoteResult(Guid NoteId, DateOnly NoteDate);
