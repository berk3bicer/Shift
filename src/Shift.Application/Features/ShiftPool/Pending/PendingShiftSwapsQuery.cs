using MediatR;

namespace Shift.Application.Features.ShiftPool.Pending;

// Yöneticinin onay kuyruğu: tüm bekleyen (Pending) havuz talepleri.
// Tenant izolasyonu global filter'dan — PendingTimeOffQuery ile aynı desen.
public record PendingShiftSwapsQuery() : IRequest<IReadOnlyList<PendingShiftSwapDto>>;

public record PendingShiftSwapDto(
    Guid SwapId,
    int Type,
    Guid ShiftId,
    Guid BranchId,
    string BranchName,
    Guid PositionId,
    string PositionName,
    DateTime StartTime,
    DateTime EndTime,
    Guid RequestedByUserId,
    string RequestedByUserName,
    DateTime CreatedAt
)
{
    // Give'de talep edenin kendi açıklaması.
    public string? Note { get; init; }
    // Take'te: vardiyayı havuza bırakan (hâlâ sahibi olan) kişi ve açıklaması.
    public string? OfferedBy { get; init; }
    public string? OfferNote { get; init; }
    public string? PositionColor { get; init; }

    // Onaylanırsa doğacak kanun uyarıları (yalnız vardiya alma talebinde).
    public IReadOnlyList<string> Warnings { get; init; } = [];
}
