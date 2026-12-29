using System.Runtime.CompilerServices;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Features.Attachments.UploadUrl;
using Shift.Application.Features.Documents;
using Shift.Application.Features.Expenses;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.PayItems;
using Shift.Application.Features.PayrollFiles;
using Shift.Application.Features.Positions.Create;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Staff.SetRate;
using Shift.Application.Features.TimeOff.Create;
using Shift.Application.Features.Tips;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

public class PilotModeTests
{
    private static object Blank(Type t) => RuntimeHelpers.GetUninitializedObject(t);

    [Theory]
    [InlineData(typeof(PayItemsQuery))]
    [InlineData(typeof(AddPayItemCommand))]
    [InlineData(typeof(RequestAdvanceCommand))]
    [InlineData(typeof(ExpensesQuery))]
    [InlineData(typeof(DistributeTipsCommand))]
    [InlineData(typeof(MyTipsQuery))]
    [InlineData(typeof(MyDocumentsQuery))]
    [InlineData(typeof(UploadMyDocumentFileCommand))]
    [InlineData(typeof(PayrollFileQuery))]
    [InlineData(typeof(SetStaffRateCommand))]
    [InlineData(typeof(CloseOvertimePeriodCommand))]
    [InlineData(typeof(CreateUploadUrlCommand))]
    public void Pilotta_kapali_istekler_reddedilir(Type request)
    {
        using (PilotMode.Force(true)) Assert.True(PilotMode.Closes(Blank(request)));
        using (PilotMode.Force(false)) Assert.False(PilotMode.Closes(Blank(request)));
    }

    [Fact]
    public void Pilotta_operasyon_istekleri_acik_kalir()
    {
        using var _ = PilotMode.Force(true);
        Assert.False(PilotMode.Closes(Blank(typeof(ShiftsQueryMarker))));
    }

    [Fact]
    public async Task Pilotta_sahip_bile_ucret_bahsis_ve_belge_izni_almaz()
    {
        var tenant = Guid.NewGuid();
        var db = new ShiftDbContext(
            new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options,
            new FakeTenantProvider { CurrentTenantId = tenant });
        var role = new Role { Type = RoleType.Owner, Name = "Owner" };
        var owner = new User { TenantId = tenant, FullName = "sahip", Email = "s@x.com", PasswordHash = "x", IsActive = true };
        db.AddRange(role, owner);
        db.UserRoles.Add(new UserRole { TenantId = tenant, UserId = owner.Id, RoleId = role.Id });
        await db.SaveChangesAsync();
        var cu = new FakeCurrentUserProvider { CurrentUserId = owner.Id };

        using (PilotMode.Force(false))
        {
            var open = await AccessScope.LoadAsync(db, cu, CancellationToken.None);
            Assert.True(open.SeesPay);
            Assert.True(open.Can(Permission.Tips | Permission.Documents));
        }
        using (PilotMode.Force(true))
        {
            var closed = await AccessScope.LoadAsync(db, cu, CancellationToken.None);
            Assert.False(closed.SeesPay);
            Assert.False(closed.Can(Permission.Tips));
            Assert.False(closed.Can(Permission.Documents));
            Assert.True(closed.Can(Permission.Schedule | Permission.TimeClock | Permission.Team));   // operasyon açık
            await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                new AccessPolicy(db, cu).CheckAsync(new CreatePositionCommand("Barista", null, 150, true), CancellationToken.None));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() =>
                new AccessPolicy(db, cu).CheckAsync(new CreateTimeOffCommand(new(2027, 1, 4), new(2027, 1, 5), TimeOffType.Sick, null), CancellationToken.None));
        }
    }

    private sealed record ShiftsQueryMarker;
}
