using MediatR;

namespace Shift.Application.Features.Availabilities.List;

// Bir personelin ONAYLI müsaitlik kayıtları (çizelge ve yönetici listesi bunu kullanır).
public record ListAvailabilitiesQuery(Guid UserId)
    : IRequest<IReadOnlyList<AvailabilityDto>>;

public record AvailabilityDto(
    Guid Id,
    Guid UserId,
    int DayOfWeek,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Reason,
    int Status
);