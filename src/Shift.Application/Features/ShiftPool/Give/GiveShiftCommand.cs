using MediatR;

namespace Shift.Application.Features.ShiftPool.Give;

// Sahibi kendi vardiyasını havuza sunar. UserId token'dan gelir (IDOR koruması) —
// hangi personelin sunduğunu client söylemez, ShiftId'nin sahibi olup olmadığı
// handler'da kontrol edilir.
// Note: neden bırakıldığı — zorunlu, yalnız yöneticilere gösterilir.
public record GiveShiftCommand(Guid ShiftId, string? Note) : IRequest<ShiftSwapDto>;
