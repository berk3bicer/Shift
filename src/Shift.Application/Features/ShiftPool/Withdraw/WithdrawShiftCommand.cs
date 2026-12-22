using MediatR;

namespace Shift.Application.Features.ShiftPool.Withdraw;

// Sahibi, havuza bıraktığı vardiyadan vazgeçer. Kimlik token'dan gelir; sahiplik handler'da denetlenir.
public record WithdrawShiftCommand(Guid ShiftId) : IRequest<Unit>;
