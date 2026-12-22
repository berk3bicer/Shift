using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Availabilities.Decide;

// Yönetici bekleyen müsaitlik taleplerini onaylar ya da reddeder. Bir kişinin birkaç günü
// tek seferde sonuçlandırılabilir; kişiye tek bildirim gider.
public record DecideAvailabilitiesCommand(IReadOnlyList<Guid> Ids, bool Approve) : IRequest<Unit>;

public class DecideAvailabilitiesValidator : AbstractValidator<DecideAvailabilitiesCommand>
{
    public DecideAvailabilitiesValidator() => RuleFor(x => x.Ids).NotEmpty();
}

public class DecideAvailabilitiesHandler : IRequestHandler<DecideAvailabilitiesCommand, Unit>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public DecideAvailabilitiesHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<Unit> Handle(DecideAvailabilitiesCommand request, CancellationToken ct)
    {
        var deciderId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        var ids = request.Ids.Distinct().ToList();
        var items = await _db.Availabilities.Where(a => ids.Contains(a.Id)).ToListAsync(ct);
        if (items.Count != ids.Count)
            throw new InvalidOperationException("Bu talep geri çekilmiş.");
        if (items.Any(a => a.Status != AvailabilityStatus.Pending))
            throw new InvalidOperationException("Bu talep zaten sonuçlanmış.");

        foreach (var a in items)
        {
            a.Status = request.Approve ? AvailabilityStatus.Approved : AvailabilityStatus.Rejected;
            a.DecidedByUserId = deciderId;
            a.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var person in items.GroupBy(a => a.UserId))
        {
            var slots = AvailabilityText.Slots(person.ToList());
            if (request.Approve)
                Notifier.Add(_db, person.Key, NotificationType.AvailabilityApproved,
                    $"Müsait olmadığın saatler onaylandı: {slots}.", person.First().Id);
            else
                Notifier.Add(_db, person.Key, NotificationType.AvailabilityRejected,
                    $"Müsait olmadığın saatler onaylanmadı: {slots}.", person.First().Id);
        }

        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
