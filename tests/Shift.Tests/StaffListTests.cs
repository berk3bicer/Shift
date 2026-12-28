using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Services;
using Shift.Application.Features.Documents;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Detail;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.Lists;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Domain.Entities;

namespace Shift.Tests;

// İşe giriş ve çıkış listesi: açılış, şablon, otomatik satırlar, ayrılış günü ve yetkiler.
public class StaffListTests
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(BusinessTime.Now());

    private static Task<StaffListsDto> Lists(FileWorld w, string person, string who = "sahip")
        => w.SendAsync(who, new StaffListsQuery(w.Id[person]));
    private static Task<Guid> Start(FileWorld w, string person, StaffListKind kind = StaffListKind.Exit, DateOnly? leaving = null, string who = "sahip")
        => w.SendAsync(who, new StartStaffListCommand(w.Id[person], kind, leaving));
    private static Task<DateOnly?> End(FileWorld w, string person)
        => w.DbAsync(db => db.Users.Where(u => u.Id == w.Id[person]).Select(u => u.EmploymentEndDate).SingleAsync());
    private static Task<ListTemplateDto> Template(FileWorld w, StaffListKind kind) => w.SendAsync("sahip", new ListTemplateQuery(kind));

    [Fact]
    public async Task Davet_Edilene_Giris_Listesi_Kendiliginden_Acilir_Mevcut_Ekibe_Acilmaz()
    {
        using var w = await FileWorld.CreateAsync();
        var one = await w.SendAsync("sahip", new CreateStaffCommand("Yeni", "yeni@y.com", RoleType.Staff, [w.BranchA], null));
        var bulk = await w.SendAsync("sahip", new InviteStaffListCommand(w.BranchA, [new("Toplu", "toplu@y.com", null)]));
        Assert.Equal(StaffRowOutcome.Invited, bulk.Single().Outcome);
        var lists = await w.DbAsync(db => db.StaffLists.Include(l => l.Steps).ToListAsync());
        Assert.Equal(2, lists.Count);
        Assert.All(lists, l => Assert.Equal((StaffListKind.Entry, 4), (l.Kind, l.Steps.Count)));

        var open = (await w.SendAsync("sahip", new StaffListsQuery(one.UserId))).Open!;
        Assert.Equal(["SGK girişi yapıldı", "Sözleşme imzalandı", "Kıyafet ve ekipman verildi", "İşyeri ve kurallar anlatıldı",
            "Hesabını açtı", "Pozisyonu seçildi", "İşe giriş tarihi yazıldı"], open.Steps.Select(s => s.Title));
        Assert.Null((await Lists(w, "ayse")).Open);
        var row = (await w.SendAsync("sahip", new ListStaffQuery())).Single(s => s.Id == one.UserId);
        Assert.Equal((StaffListKind.Entry, 0, 7), (row.OpenList!.Kind, row.OpenList.Done, row.OpenList.Total));
        Assert.Null((await w.SendAsync("sahip", new StaffDetailQuery(w.Id["ayse"]))).OpenList);
    }

    [Fact]
    public async Task Sablon_Sahibindir_Bos_Liste_Gecerlidir_Acik_Liste_Degismez()
    {
        using var w = await FileWorld.CreateAsync();
        Assert.Equal((4, true), ((await Template(w, StaffListKind.Entry)).Items.Count, (await Template(w, StaffListKind.Entry)).IsSuggested));
        await Start(w, "ayse", StaffListKind.Entry);
        await w.SendAsync("sahip", new SaveListTemplateCommand(StaffListKind.Entry, [new(null, " Anahtar verildi ", "")]));
        var saved = await Template(w, StaffListKind.Entry);
        Assert.Equal(("Anahtar verildi", (string?)null, false), (saved.Items.Single().Title, saved.Items.Single().Note, saved.IsSuggested));
        Assert.True((await Template(w, StaffListKind.Exit)).IsSuggested);
        Assert.Equal(4, (await Lists(w, "ayse")).Open!.Steps.Count(s => !s.Auto));

        await w.SendAsync("sahip", new SaveListTemplateCommand(StaffListKind.Entry, []));
        Assert.Equal((0, false), ((await Template(w, StaffListKind.Entry)).Items.Count, (await Template(w, StaffListKind.Entry)).IsSuggested));
        await Start(w, "can", StaffListKind.Entry);
        Assert.All((await Lists(w, "can")).Open!.Steps, s => Assert.True(s.Auto));

        await Assert.ThrowsAsync<FluentValidation.ValidationException>(() => w.SendAsync("sahip", new SaveListTemplateCommand(StaffListKind.Exit, [new(null, "a", null)])));
        foreach (var who in new[] { "yonetici", "yetkili" })
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new ListTemplateQuery(StaffListKind.Entry)));
    }

    [Fact]
    public async Task Yetki_Ekip_Izni_Ve_Karar_Verebilme()
    {
        using var w = await FileWorld.CreateAsync();
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Start(w, "ayse", who: "can"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Start(w, "ayse", who: "bos"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Start(w, "bora", who: "yonetici"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => Start(w, "yonetici", who: "yonetici"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Start(w, "sahip"));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => Start(w, "ayse", who: "yabanci"));
        var id = await Start(w, "ayse", who: "yonetici");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Start(w, "ayse"));
        var step = (await Lists(w, "ayse", "yonetici")).Open!.Steps.First(s => !s.Auto).Id!.Value;
        foreach (var who in new[] { "ayse", "bos", "uzak" })
        {
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => Lists(w, "ayse", who));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new SetListStepCommand(step, true)));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new CloseStaffListCommand(id)));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new DeleteStaffListCommand(id)));
        }
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("yabanci", new SetListStepCommand(step, true)));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("yabanci", new DeleteStaffListCommand(id)));
        Assert.Empty(await w.DbAsync(db => db.Notifications.ToListAsync()));   // kişiye haber gitmez

        // Telefon ve işe giriş günü yalnız yönetebilene.
        await w.DbAsync(async db => { (await db.Users.SingleAsync(u => u.Id == w.Id["ayse"])).PhoneNumber = "555"; await db.SaveChangesAsync(); });
        Assert.Equal("555", (await w.SendAsync("yonetici", new StaffDetailQuery(w.Id["ayse"]))).PhoneNumber);
                Assert.Null((await w.SendAsync("yetkili", new StaffDetailQuery(w.Id["yonetici"]))).PhoneNumber);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("yabanci", new StaffDetailQuery(w.Id["ayse"])));
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync("can", new StaffDetailQuery(w.Id["ayse"])));   // personel panele girmez
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("uzak", new StaffDetailQuery(w.Id["ayse"])));
    }

    [Fact]
    public async Task Otomatik_Satirlar_Izne_Gore_Gelir_Ve_Canli_Okunur()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await w.SendAsync("sahip", new SaveDocumentTypeCommand(null, "Sözleşme", null, false, false));
        await Start(w, "ayse", StaffListKind.Entry);
        async Task<List<StaffListStepDto>> Auto(string who) => (await Lists(w, "ayse", who)).Open!.Steps.Where(s => s.Auto).ToList();
        Assert.Contains(await Auto("yetkili"), s => s is { Title: "İstenen belgeler tamam (1 eksik)", Done: false, Target: "documents", Id: null });
        Assert.DoesNotContain(await Auto("yonetici"), s => s.Target == "documents");
        await w.SendAsync("sahip", new MarkDocumentCommand(w.Id["ayse"], type, true, null));
        Assert.Contains(await Auto("yetkili"), s => s is { Title: "İstenen belgeler tamam", Done: true });

        await w.DbAsync(async db =>
        {
            db.PayItems.Add(new PayItem { TenantId = w.Tenant, UserId = w.Id["can"], Status = PayItemStatus.Requested, Amount = 100 });
            await db.SaveChangesAsync();
        });
        await Start(w, "can");
        Assert.Contains((await Lists(w, "can")).Open!.Steps, s => s is { Title: "Bekleyen avans/kesinti isteği kalmadı", Done: false, Target: "payroll" });
        Assert.DoesNotContain((await Lists(w, "can", "yetkili")).Open!.Steps, s => s.Target == "payroll");
    }

    [Fact]
    public async Task Pasiflestirme_Cikis_Listesi_Acar_Ayrildigi_Gunu_Tahmin_Etmez()
    {
        using var w = await FileWorld.CreateAsync();
        await w.DbAsync(async db =>
        {
            db.TimeClocks.Add(new TimeClock { TenantId = w.Tenant, BranchId = w.BranchA, UserId = w.Id["can"],
                CheckInTime = Today.AddDays(-2).ToDateTime(new TimeOnly(9, 0), DateTimeKind.Utc) });
            await db.SaveChangesAsync();
        });
        await Start(w, "ayse", leaving: Today);
        await Start(w, "can", leaving: Today.AddDays(-3));      // son girişten önce
        await Start(w, "bora", leaving: Today.AddDays(3));      // ileri
        foreach (var p in new[] { "ayse", "can", "bora", "yonetici" })
            await w.SendAsync("sahip", new DeactivateStaffCommand(w.Id[p]));
        Assert.Equal(Today, await End(w, "ayse"));
        Assert.Null(await End(w, "can"));
        Assert.Null(await End(w, "bora"));
        Assert.Null(await End(w, "yonetici"));                  // listesi yoktu: açılır, gün sorulur
        var open = (await Lists(w, "yonetici")).Open!;
        Assert.Equal((StaffListKind.Exit, (DateOnly?)null), (open.Kind, open.LeavingOn));
        Assert.Contains(open.Steps, s => s is { Title: "Hesabı kapatıldı", Done: true });
        Assert.Contains(open.Steps, s => s is { Title: "Ayrıldığı gün yazıldı", Done: false });
        Assert.Equal(4, await w.DbAsync(db => db.StaffLists.CountAsync()));

        await w.SendAsync("sahip", new ReactivateStaffCommand(w.Id["ayse"]));
        var back = await Lists(w, "ayse");
        Assert.Null(back.Open);
        Assert.Single(back.Closed);
    }

    [Fact]
    public async Task Satirlar_Kapatma_Ve_Vazgec()
    {
        using var w = await FileWorld.CreateAsync();
        await Start(w, "ayse", StaffListKind.Entry);
        var exit = await Start(w, "ayse");
        Assert.Equal(StaffListKind.Exit, (await Lists(w, "ayse")).Open!.Kind);
        var custom = await w.SendAsync("yonetici", new AddListStepCommand(exit, " Kart teslim alındı "));
        await w.SendAsync("yonetici", new SetListStepCommand(custom, true));
        var step = (await Lists(w, "ayse")).Open!.Steps.Single(s => s.Id == custom);
        Assert.Equal(("Kart teslim alındı", true, "yonetici"), (step.Title, step.Done, step.DoneByName));
        await w.SendAsync("sahip", new SetLeavingOnCommand(exit, Today.AddDays(7)));
        Assert.Equal(Today.AddDays(7), (await Lists(w, "ayse")).Open!.LeavingOn);
        await w.SendAsync("sahip", new DeleteListStepCommand(custom));

        // Vazgeçince giriş listesi yerinde durur.
        await w.SendAsync("sahip", new DeleteStaffListCommand(exit));
        Assert.Equal(StaffListKind.Entry, (await Lists(w, "ayse")).Open!.Kind);
        exit = await Start(w, "ayse");
        await w.SendAsync("yonetici", new CloseStaffListCommand(exit));   // eksikken de kapanır
        var lists = await Lists(w, "ayse");
        Assert.Null(lists.Open);
        Assert.Equal(2, lists.Closed.Count);
        Assert.All(lists.Closed, l => Assert.Equal("yonetici", l.ClosedByName));
        Assert.All(lists.Closed.SelectMany(l => l.Steps), s => Assert.False(s.Auto));
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new DeleteStaffListCommand(exit)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new AddListStepCommand(exit, "Yeni satır")));
    }
}
