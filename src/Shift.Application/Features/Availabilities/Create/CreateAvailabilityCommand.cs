using MediatR;

namespace Shift.Application.Features.Availabilities.Create;

// Yönetici, personelin müsait OLMADIĞI tekrar eden zaman dilimini girer (doğrudan onaylı).
// Personelin kendi bildirimi: RequestAvailabilityCommand.
public record CreateAvailabilityCommand(
    Guid UserId,
    DayOfWeek DayOfWeek,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Reason
) : IRequest<CreateAvailabilityResult>;

public record CreateAvailabilityResult(Guid AvailabilityId);