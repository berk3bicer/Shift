using MediatR;

namespace Shift.Application.Features.Positions.Create;

public record CreatePositionCommand(
    string Name,
    string? ColorCode,
    decimal? HourlyRate,
    // Controller doldurur (istemciden gelmez): yönetici saat ücreti veremez.
    bool CanSetRate = true
) : IRequest<CreatePositionResult>;

public record CreatePositionResult(Guid PositionId);