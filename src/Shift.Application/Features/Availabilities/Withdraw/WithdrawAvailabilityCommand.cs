using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Availabilities.Withdraw;

// Personel, bekleyen talebini geri çeker ya da reddedileni listesinden kaldırır.
// Onaylı kaydı yalnız yönetici siler: müsaitliğe neyin yazılı olduğu onun kararıdır.
public record WithdrawAvailabilityCommand(Guid Id) : IRequest<Unit>;

public class WithdrawAvailabilityHandler : IRequestHandler<WithdrawAvailabilityCommand, Unit>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public WithdrawAvailabilityHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<Unit> Handle(WithdrawAvailabilityCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var item = await _db.Availabilities.FirstOrDefaultAsync(a => a.Id == request.Id, ct)
            ?? throw new InvalidOperationException("Müsaitlik kaydı bulunamadı.");
        if (item.UserId != userId)
            throw new ForbiddenAccessException("Yalnızca kendi talebini geri çekebilirsin.");
        if (item.Status == AvailabilityStatus.Approved)
            throw new InvalidOperationException("Bu saatler onaylandı; değiştirmek için yöneticinle konuş.");

        _db.Availabilities.Remove(item);
        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
