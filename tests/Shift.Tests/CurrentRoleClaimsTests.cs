using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Shift.API;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

public class CurrentRoleClaimsTests
{
    [Fact]
    public async Task Rol_Tokendan_Degil_Veritabanindan_Okunur()
    {
        var options = new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var user = new User { TenantId = Guid.NewGuid(), FullName = "a", Email = "a@x.com" };
        var role = new Role { Type = RoleType.Custom, Name = "Özel rol" };
        using var db = new ShiftDbContext(options, new FakeTenantProvider()); // oturum henüz kurulmadı
        db.AddRange(user, role, new UserRole { TenantId = user.TenantId, UserId = user.Id, RoleId = role.Id });
        await db.SaveChangesAsync();

        async Task<ClaimsPrincipal> Of(params Claim[] claims)
            => await new CurrentRoleClaims(db).TransformAsync(new ClaimsPrincipal(new ClaimsIdentity(claims, "jwt")));

        var me = await Of(new Claim("userId", user.Id.ToString()), new Claim("tenantId", "t"), new Claim(ClaimTypes.Role, "Owner"));
        Assert.Equal((true, false, "t"), (me.IsInRole("Custom"), me.IsInRole("Owner"), me.FindFirst("tenantId")!.Value));
        Assert.True((await Of(new Claim(ClaimTypes.Role, "Founder"))).IsInRole("Founder")); // kurucunun oturumuna dokunulmaz
    }
}
