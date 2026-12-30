using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Staff.Lists;

namespace Shift.Application.Features.Staff.Reactivate;

// Pasifleştirilen (işten ayrılıp dönen) personeli yeniden aç. Hesabını hiç açmadan ayrılan kişi
// yeniden "hesabı açılmamış" olur: giremez, davet ya da kodla hesabını açar.
public record ReactivateStaffCommand(Guid UserId) : IRequest;

public class ReactivateStaffHandler : IRequestHandler<ReactivateStaffCommand>
{
    private readonly IShiftDbContext _db;

    public ReactivateStaffHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(ReactivateStaffCommand request, CancellationToken ct)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");

        if (user.IsActive)
            throw new InvalidOperationException("Kullanıcı zaten aktif.");

        if (user.ErasedAt != null)
            throw new InvalidOperationException("Bu kişinin bilgileri silindi. Yeni bir davet gönder.");

        var hasAccount = !string.IsNullOrEmpty(user.PasswordHash);
        if (!hasAccount && user.DeactivatedAt is null)
            throw new InvalidOperationException(
                "Bu kişi daveti henüz kabul etmedi. Daveti yeniden gönder.");

        user.IsActive = hasAccount;
        (user.DeactivatedAt, user.EmploymentEndDate) = (null, null);
        user.UpdatedAt = DateTime.UtcNow;
        await StaffListRules.OnReactivateAsync(_db, user.Id, ct);
        await _db.SaveChangesAsync(ct);
    }
}
