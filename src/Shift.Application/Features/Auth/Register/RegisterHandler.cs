using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.Register;

public class RegisterHandler : IRequestHandler<RegisterCommand, RegisterResult>
{
    private readonly IShiftDbContext _db;
    private readonly EmailVerificationService _verification;
    private readonly NewSignupNotice _notice;
    private readonly ILogger<RegisterHandler> _log;

    public RegisterHandler(IShiftDbContext db, EmailVerificationService verification, NewSignupNotice notice, ILogger<RegisterHandler> log)
    {
        _db = db;
        _verification = verification;
        _notice = notice;
        _log = log;
    }

    public async Task<RegisterResult> Handle(RegisterCommand request, CancellationToken ct)
    {
        var email = EmailText.Clean(request.Email);
        // Aynı e-posta global olarak kullanılmış mı? (Tenant henüz yok, filtre devrede değil)
        var emailExists = await _db.Users
            .IgnoreQueryFilters()
            .AnyAsync(u => u.Email != null && u.Email.ToLower() == email, ct);

        if (emailExists)
            throw new InvalidOperationException("Bu e-posta zaten kayıtlı.");

        // 1) Yeni Tenant (işletme) — 30 günlük deneme Tenant'ın varsayılanıyla başlar
        var tenant = new Tenant
        {
            Name = request.BusinessName,
            Type = (BusinessType)request.BusinessType
        };
        _db.Tenants.Add(tenant);

        // 2) İlk User (sahip)
        var user = new User
        {
            TenantId = tenant.Id,
            FullName = request.FullName,
            Email = email,
            PhoneNumber = PhoneNumbers.Clean(request.Phone),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password)
        };
        _db.Users.Add(user);

        // 3) Owner rolü ataması (seed'lediğimiz sabit Owner Id)
        var ownerRoleId = Guid.Parse("11111111-1111-1111-1111-111111111111");
        _db.UserRoles.Add(new UserRole
        {
            TenantId = tenant.Id,
            UserId = user.Id,
            RoleId = ownerRoleId
        });

        _db.BreakTypes.AddRange(BreakType.Defaults(tenant.Id));

        _db.ConsentRecords.Add(new ConsentRecord
        {
            TenantId = tenant.Id, UserId = user.Id, TextVersion = request.KvkkVersion!,
            Source = ConsentSource.Register, IpAddress = request.ClientIp
        });

        await _db.SaveChangesAsync(ct);

        // İki e-posta aynı anda gider: kayıt olan ikincisini ayrıca beklemesin.
        var notice = _notice.SendAsync(tenant, user.FullName, ct);

        // Hesap açıldı: e-posta sunucusu yanıt vermezse kayıt bozulmasın, panelden yeniden gönderilir.
        try
        {
            await _verification.SendAsync(user, ct);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Doğrulama e-postası gönderilemedi: {UserId}", user.Id);
        }

        await notice;
        return new RegisterResult(tenant.Id, user.Id);
    }
}