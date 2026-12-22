using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Availabilities.Create;

public class CreateAvailabilityHandler
    : IRequestHandler<CreateAvailabilityCommand, CreateAvailabilityResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public CreateAvailabilityHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<CreateAvailabilityResult> Handle(
        CreateAvailabilityCommand request, CancellationToken ct)
    {
        // FK güvenliği: personel bu tenant'ta var mı? (global filter altında)
        var userExists = await _db.Users.AnyAsync(u => u.Id == request.UserId, ct);
        if (!userExists)
            throw new InvalidOperationException("Personel bulunamadı.");

        var availability = new Availability
        {
            // TenantId YOK — interceptor damgalar
            UserId = request.UserId,
            DayOfWeek = request.DayOfWeek,
            StartTime = request.StartTime,
            EndTime = request.EndTime,
            Reason = request.Reason,
            Status = AvailabilityStatus.Approved, // yönetici giriyor: ayrıca onay gerekmez
            DecidedByUserId = _currentUser.GetUserId()
        };

        _db.Availabilities.Add(availability);
        if (request.UserId != _currentUser.GetUserId())
            Notifier.Add(_db, request.UserId, NotificationType.AvailabilityApproved,
                $"Yöneticin müsait olmadığın saatlere ekledi: {AvailabilityText.Slot(availability)}.", availability.Id);
        await _db.SaveChangesAsync(ct);

        return new CreateAvailabilityResult(availability.Id);
    }
}