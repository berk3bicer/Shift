using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.Expenses;
using Shift.Domain.Entities;
using Shift.Infrastructure.Persistence;

namespace Shift.Tests;

// İşletme giderleri: yalnız sahip, silinmez iptal edilir.
public class ExpenseTests
{
    private readonly Guid _t = Guid.NewGuid();
    private static readonly DateOnly Today = DateOnly.FromDateTime(BusinessTime.Now());
    private readonly FakeTenantProvider _tenant = new();
    private readonly FakeCurrentUserProvider _cu = new();
    private ShiftDbContext _db = null!;
    private Guid _branch, _owner, _manager, _staff;

    private async Task SetupAsync()
    {
        _tenant.CurrentTenantId = _t;
        _db = new ShiftDbContext(new DbContextOptionsBuilder<ShiftDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, _tenant);
        var branch = new Branch { TenantId = _t, Name = "Merkez" };
        var roles = Enum.GetValues<RoleType>().ToDictionary(r => r, r => new Role { Type = r, Name = r.ToString() });
        _db.AddRange(branch, new Tenant { Id = _t, Name = "Deneme Kafe" });
        _db.AddRange(roles.Values);
        Guid Person(string name, RoleType role)
        {
            var u = new User { TenantId = _t, FullName = name, Email = Guid.NewGuid() + "@x.com", PasswordHash = "x", IsActive = true };
            _db.AddRange(u, new UserRole { TenantId = _t, UserId = u.Id, RoleId = roles[role].Id });
            return u.Id;
        }
        _branch = branch.Id;
        (_owner, _manager, _staff) = (Person("Sahip", RoleType.Owner), Person("Müdür", RoleType.Manager), Person("Ayşe", RoleType.Staff));
        await _db.SaveChangesAsync();
        _cu.CurrentUserId = _owner;
    }

    private ExpenseHandlers Expenses => new(_db, _cu);
    private Task Check(object request) => new AccessPolicy(_db, _cu).CheckAsync(request, default);
    private Task<IReadOnlyList<ExpenseDto>> List(DateOnly month) => Expenses.Handle(new ExpensesQuery(month), default);

    [Fact]
    public async Task Ekle_Listele_Ay_Suz_Iptal()
    {
        await SetupAsync();
        var month = PayrollMonth.Of(Today);
        var id = await Expenses.Handle(new AddExpenseCommand("  Temizlik malzemesi ", 250.50m, Today, _branch, " deterjan "), default);
        await Expenses.Handle(new AddExpenseCommand("Eski", 10, month.AddDays(-1)), default);

        var row = Assert.Single(await List(month));
        Assert.Equal((id, "Temizlik malzemesi", 250.50m, "Merkez", "deterjan", "Sahip", false),
            (row.Id, row.Title, row.Amount, row.BranchName, row.Note, row.CreatedBy, row.Cancelled));
        Assert.Null(Assert.Single(await List(month.AddMonths(-1))).BranchName);
        Assert.Empty(await _db.Notifications.ToListAsync());

        await Expenses.Handle(new CancelExpenseCommand(id), default);
        Assert.True(Assert.Single(await List(month)).Cancelled);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Expenses.Handle(new CancelExpenseCommand(id), default));
        Assert.Equal(2, await _db.Expenses.CountAsync());   // satır silinmez
    }

    [Fact]
    public async Task Baska_Isletme_Goremez_Sube_Isletmenin_Olmali()
    {
        await SetupAsync();
        var id = await Expenses.Handle(new AddExpenseCommand("Süt", 5, Today), default);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Expenses.Handle(new AddExpenseCommand("Süt", 5, Today, Guid.NewGuid()), default));

        _tenant.CurrentTenantId = Guid.NewGuid();
        Assert.Empty(await List(Today));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Expenses.Handle(new CancelExpenseCommand(id), default));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Expenses.Handle(new AddExpenseCommand("Süt", 5, Today, _branch), default));
    }

    [Fact]
    public async Task Yalniz_Sahip()
    {
        await SetupAsync();
        object[] requests = [new ExpensesQuery(Today), new AddExpenseCommand("x", 1, Today), new CancelExpenseCommand(Guid.NewGuid())];
        foreach (var r in requests) await Check(r);
        foreach (var user in new[] { _manager, _staff })
        {
            _cu.CurrentUserId = user;
            foreach (var r in requests) await Assert.ThrowsAsync<ForbiddenAccessException>(() => Check(r));
        }
    }

    [Fact]
    public void Gecersiz_Tutar_Tarih_Baslik()
    {
        var v = new AddExpenseValidator();
        Assert.True(v.Validate(new AddExpenseCommand("Süt", 1, Today)).IsValid);
        foreach (var bad in new[]
        {
            new AddExpenseCommand("Süt", 0, Today), new AddExpenseCommand("Süt", 1.001m, Today), new AddExpenseCommand("Süt", 1_000_001, Today),
            new AddExpenseCommand("Süt", 1, Today.AddDays(1)), new AddExpenseCommand("Süt", 1, Today.AddYears(-1).AddDays(-1)),
            new AddExpenseCommand("   ", 1, Today), new AddExpenseCommand(null!, 1, Today), new AddExpenseCommand(new string('a', 81), 1, Today),
            new AddExpenseCommand("Süt", 1, Today, Note: new string('a', 201))
        })
            Assert.False(v.Validate(bad).IsValid, bad.ToString());
    }
}
