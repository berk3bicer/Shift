using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Shift.API.RateLimiting;
using System.Security.Claims;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Auth.Login;
using Shift.Application.Features.Auth.Logout;
using Shift.Application.Features.Auth.Refresh;
using Shift.Application.Features.Auth.AcceptInvite;
using Shift.Application.Features.Auth.ChangePassword;
using Shift.Application.Features.Auth.InviteInfo;
using Shift.Application.Features.Auth.FixEmail;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.ResendVerification;
using Shift.Application.Features.Auth.ResetPassword;
using Shift.Application.Features.Auth.VerifyEmail;
using Shift.Application.Common.Services;

namespace Shift.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IMediator _mediator;
    private readonly IShiftDbContext _db;
    private readonly IConfiguration _config;
    private readonly ICurrentUserProvider _currentUser;

    public AuthController(IMediator mediator, IShiftDbContext db, IConfiguration config, ICurrentUserProvider currentUser)
    {
        _currentUser = currentUser;
        _config = config;
        _mediator = mediator;
        _db = db;
    }

    // KVKK onay kaydına yazılır; hız sınırıyla aynı güven kuralı.
    private string ClientIp => ClientIpResolver.Resolve(HttpContext, _config["Bff:SharedSecret"]);

    // Dar limit (forgot ile aynı): register hesap YARATIR — otomatik enumeration/spam
    // hesap üretimini yavaşlatır. Normal kullanıcıda seyrek aksiyon, 5/15dk rahatsız etmez.
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterCommand command)
    {
        var result = await _mediator.Send(command with { ClientIp = ClientIp });
        return Ok(result);
    }

    // Şifre tahmini sınırı, ağ ve hesap başına; yalnız hatalı denemeler sayılır.
    [ServiceFilter<FailedLoginLimitFilter>]
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var userId = User.FindFirst("userId")?.Value;
        var tenantId = User.FindFirst("tenantId")?.Value;
        var name = User.FindFirst(ClaimTypes.Name)?.Value;
        var roles = User.FindAll(ClaimTypes.Role).Select(c => c.Value);

        // Birincil şube (clock-in için). Veri modeli çoğa-çok (UserBranch) ama pratikte
        // Staff tek şubede — ilk atanan şubeyi (CreatedAt) deterministik döndürürüz.
        // Owner UserBranch'te yer almaz → null (Owner zaten şube seçiciyi kullanır).
        // Salt-okuma projeksiyon; şema değişmez (migration yok). Tenant filtresi otomatik.
        // branches: çalıştığı şubelerin hepsi. Personel ekranı liste ve notlarda bugünkü vardiyanın
        // şubesini seçer; /api/branches personele kapalıdır.
        var branches = Guid.TryParse(userId, out var uid)
            ? await _db.UserBranches
                .Where(ub => ub.UserId == uid)
                .OrderBy(ub => ub.CreatedAt).ThenBy(ub => ub.Id)
                .Select(ub => new { id = ub.BranchId, name = ub.Branch.Name })
                .ToListAsync()
            : [];
        Guid? branchId = branches.Count > 0 ? branches[0].id : null;

        // Panel bandı ve salt okunur uyarısı: asıl engel SubscriptionBehavior'da.
        var account = await _db.Users.AsNoTracking().Include(u => u.Tenant).FirstOrDefaultAsync(u => u.Id == uid);
        if (account is null) return Unauthorized();
        // Özel rolün izinleri DB'den okunur: sahip değiştirince menü de hemen değişir.
        var me = await AccessScope.LoadAsync(_db, _currentUser, HttpContext.RequestAborted);
        // Ortak kayıtları (pozisyon, bütün şubelerin kartı) değiştirebilir mi: sahip ya da her şubeye bakan kişi.
        var coversAll = await me.CoversAllAsync(_db, HttpContext.RequestAborted);
        var emailVerified = account.EmailVerifiedAt is not null;
        var subscription = SubscriptionRules.Of(account.Tenant, DateTime.UtcNow);

        return Ok(new { userId, tenantId, name, roles, branchId, branches, coversAll, permissions = me.Permissions, pilot = Shift.Application.Common.Authorization.PilotMode.Enabled, roleName = me.CustomRoleName, email = account.Email, emailVerified, subscription });
    }

    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [HttpPost("verify-email")]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [HttpPost("resend-verification")]
    public async Task<IActionResult> ResendVerification()
    {
        await _mediator.Send(new ResendVerificationCommand());
        return NoContent();
    }

    // Oturum açıkken şifre değiştirme; diğer cihazlardaki oturumlar kapanır. Yanlış şifre denemesi sayılır.
    [Authorize]
    [ServiceFilter<FailedLoginLimitFilter>]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Doğrulanmamış e-postayı düzeltme. Şifre ister: deneme sınırı girişteki gibi hesap başına da sayılır.
    [Authorize]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [ServiceFilter<FailedLoginLimitFilter>]
    [HttpPatch("email")]
    public async Task<IActionResult> FixEmail([FromBody] FixMyEmailCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh([FromBody] RefreshCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Çıkış: cihazın refresh token'ını iptal eder. Erişim token'ı dolmuş olabilir → anonim.
    [AllowAnonymous]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout([FromBody] LogoutCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    // Davet kabulü: davetli henüz login OLAMAZ (IsActive=false) → anonim olmak zorunda.
    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthInvite)]
    [HttpPost("accept-invite")]
    public async Task<IActionResult> AcceptInvite([FromBody] AcceptInviteCommand command)
    {
        var result = await _mediator.Send(command with { ClientIp = ClientIp });
        return Ok(result);
    }

    // Davet ekranı açılırken; kabul ile aynı sınırı paylaşır.
    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthInvite)]
    [HttpPost("invite-info")]
    public async Task<IActionResult> InviteInfo([FromBody] InviteInfoQuery query)
        => Ok(await _mediator.Send(query));

    // Cevap e-postanın kayıtlı olup olmamasından bağımsız hep aynı (enumeration koruması).
    // Rate limit bu korumayı bozmaz: IP bazlı, limit aşılana kadar cevap yine aynı 200.
    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordCommand command)
    {
        await _mediator.Send(command);
        return Ok(new { message = "E-posta kayıtlıysa sıfırlama bağlantısı gönderildi." });
    }

    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordCommand command)
    {
        await _mediator.Send(command);
        return Ok(new { message = "Şifre güncellendi. Giriş yapabilirsin." });
    }
}