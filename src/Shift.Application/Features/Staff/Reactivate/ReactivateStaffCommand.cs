using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Staff.Reactivate;

// Pasifleştirilen (işten ayrılıp dönen) personeli yeniden aç. Şifresi hiç kurulmamış
// (davet bekleyen) kişi açılamaz: giremez, önce davet kabul edilmeli.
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

        if (string.IsNullOrEmpty(user.PasswordHash))
            throw new InvalidOperationException(
                "Bu kişi daveti henüz kabul etmedi. Yeniden davet göndermelisiniz.");

        user.IsActive = true;
        user.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }
}
