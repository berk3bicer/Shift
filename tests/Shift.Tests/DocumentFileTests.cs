using System.Text;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Shift.Application.Common.Behaviors;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Documents;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Erase;
using Shift.Domain.Entities;
using Shift.Infrastructure.Background;
using Shift.Infrastructure.Storage;

namespace Shift.Tests;

// Belge dosyaları: yetki sınırları, durum geçişleri, içerik doğrulama, şifreleme ve diskte dosya kalmaması.
public class DocumentFileTests
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(BusinessTime.Now());

    private static Task<Guid> Type(FileWorld w, string name = "Sözleşme", bool expiry = false, Guid? position = null)
        => w.SendAsync("sahip", new SaveDocumentTypeCommand(null, name, position, expiry, false));
    private static Task<DocumentFileDto> Upload(FileWorld w, string who, string person, Guid type, int n = 1,
        bool newVersion = false, DateOnly? until = null)
        => w.SendAsync(who, new UploadDocumentFileCommand(w.Id[person], FileWorld.Pdf(n), "a.pdf", type, ExpiresOn: until, NewVersion: newVersion));
    private static Task<DocumentFileDto> Send(FileWorld w, string who, Guid type, int n = 1, DateOnly? until = null)
        => w.SendAsync(who, new UploadMyDocumentFileCommand(FileWorld.Pdf(n), "a.pdf", type, ExpiresOn: until));
    private static async Task<DocumentDetailDto> Doc(FileWorld w, string person, Guid type)
        => (await w.SendAsync("sahip", new PersonDocumentsQuery(w.Id[person]))).Documents.Single(d => d.TypeId == type);
    private static Task<List<Notification>> Notes(FileWorld w, NotificationType type)
        => w.DbAsync(db => db.Notifications.Where(n => n.Type == type).ToListAsync());

    [Fact]
    public async Task Yetki_Siniri_Sube_Isletme_Ozel_Rol_Ve_Kendi_Belgesi()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        var accepted = await Upload(w, "sahip", "ayse", type);
        var doc = accepted.DocumentId;

        async Task Denied<T>(string who, IRequest<T> r) => await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, r));
        async Task Hidden<T>(string who, IRequest<T> r) => await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync(who, r));
        // Hazır yönetici, izinsiz özel rol, başka şubenin yetkilisi ve personel.
        foreach (var who in new[] { "yonetici", "bos", "uzak", "can" })
        {
            await Denied(who, new PersonDocumentsQuery(w.Id["ayse"]));
            await Denied(who, new UploadDocumentFileCommand(w.Id["ayse"], FileWorld.Pdf(9), "x.pdf", type));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new MarkDocumentCommand(w.Id["ayse"], type, true, null)));
            await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync(who, new SetDocumentExpiryCommand(doc, Today)));
            await Hidden(who, new DocumentFileQuery(accepted.Id));
            await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync(who, new DeleteDocumentFileCommand(accepted.Id)));
        }
        // Başka işletmenin sahibi: hiçbir şey görmez.
        await Hidden("yabanci", new PersonDocumentsQuery(w.Id["ayse"]));
        await Hidden("yabanci", new DocumentFileQuery(accepted.Id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("yabanci", new DeleteDocumentFileCommand(accepted.Id)));
        await Hidden("yabanci", new UploadDocumentFileCommand(w.Id["ayse"], FileWorld.Pdf(9), "x.pdf", type));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("yabanci", new MarkDocumentCommand(w.Id["ayse"], type, true, null)));

        // Yetkili: kendi şubesinde görür ve ekler; tür düzenleyemez, başka şubenin listesini açamaz.
        Assert.NotNull(await w.SendAsync("yetkili", new DocumentFileQuery(accepted.Id)));
        var board = await w.SendAsync("yetkili", new DocumentBoardQuery(w.BranchA));
        Assert.Equal(["ayse", "can"], board.People.Select(p => p.Name));   // yönetici, özel rol ve kendisi yok
        Assert.All(board.Types, t => Assert.Equal(0, t.FileCount));
        Assert.Equal(1, (await w.SendAsync("sahip", new DocumentBoardQuery(w.BranchA))).Types.Single().FileCount);
        await Denied("yetkili", new DocumentBoardQuery(w.BranchB));
        await Denied("yetkili", new SaveDocumentTypeCommand(null, "Yeni", null, false, false));
        await Denied("yetkili", new PersonDocumentsQuery(w.Id["bora"]));
        // Kendi belgesi: yükleyemez, işaretleyemez, kabul edemez; gönderir.
        await Denied("yetkili", new PersonDocumentsQuery(w.Id["yetkili"]));
        await Denied("yetkili", new UploadDocumentFileCommand(w.Id["yetkili"], FileWorld.Pdf(), "x.pdf", type));
        var mine = await Send(w, "yetkili", type, 5);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => w.SendAsync("yetkili", new DecideDocumentFileCommand(mine.Id, true)));
        Assert.NotNull(await w.SendAsync("yetkili", new DocumentFileQuery(mine.Id)));

        // Kişi kendi güncel dosyasını görür; öncekini göremez.
        Assert.NotNull(await w.SendAsync("ayse", new DocumentFileQuery(accepted.Id)));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("ayse", new DeleteDocumentFileCommand(accepted.Id)));
        await Upload(w, "sahip", "ayse", type, 2, newVersion: true);
        await Hidden("ayse", new DocumentFileQuery(accepted.Id));
        Assert.NotNull(await w.SendAsync("sahip", new DocumentFileQuery(accepted.Id)));
        var list = await w.SendAsync("ayse", new MyDocumentsQuery());
        Assert.Equal((1, 0), (list.Single().Files.Count, list.Single().Previous.Count));
        Assert.Single((await Doc(w, "ayse", type)).Previous);
    }

    [Fact]
    public async Task Gorulmeyen_Dosya_Karara_Baglanmaz_Sonraki_Kabul_Sayfayi_Eskitmez()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w, "Sözleşme");
        var seen = await Send(w, "ayse", type, 1);
        var late = await Send(w, "ayse", type, 2);
        await w.SendAsync("sahip", new DecideDocumentFileCommand(seen.Id, true, FileIds: [seen.Id]));
        var doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Ok, true), (doc.State, doc.Pending));
        Assert.Equal(DocumentFileStatus.Pending, doc.Files.Single(f => f.Id == late.Id).Status);
        await w.SendAsync("sahip", new DecideDocumentFileCommand(late.Id, true, FileIds: [late.Id]));
        doc = await Doc(w, "ayse", type);
        Assert.Equal((2, 0, false), (doc.Files.Count, doc.Previous.Count, doc.Pending));
    }

    [Fact]
    public async Task Gonderim_Bekler_Tek_Bildirim_Kabul_Ve_Geri_Cevirme()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w, "İSG eğitimi", expiry: true);
        var first = await Send(w, "ayse", type, 1, Today.AddDays(100));
        await Send(w, "ayse", type, 2);
        var doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Pending, true, 2, (DateOnly?)null), (doc.State, doc.Pending, doc.Files.Count, doc.ExpiresOn));
        // Şubede izinli biri var: ona, tek kez; hazır yöneticiye ve sahibe gitmez.
        var sent = await Notes(w, NotificationType.DocumentSubmitted);
        Assert.Equal((w.Id["yetkili"], w.Id["ayse"]), Assert.Single(sent.Select(n => (n.UserId, n.RelatedEntityId!.Value))));

        await Assert.ThrowsAsync<ValidationException>(() => w.SendAsync("yetkili", new DecideDocumentFileCommand(first.Id, false, Note: " ")));
        await w.SendAsync("yetkili", new DecideDocumentFileCommand(first.Id, false, Note: "Okunmuyor."));
        doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Missing, false, 0), (doc.State, doc.Pending, doc.FileCount));
        Assert.All(doc.Files, f => Assert.Equal((DocumentFileStatus.Rejected, "Okunmuyor."), (f.Status, f.RejectNote)));
        Assert.Contains("Okunmuyor", Assert.Single(await Notes(w, NotificationType.DocumentRejected)).Message);

        // Yenisi gelince geri çevrilenler silinir (diskten de).
        var second = await Send(w, "ayse", type, 3, Today.AddDays(100));
        Assert.Single(w.Disk());
        await w.SendAsync("sahip", new DecideDocumentFileCommand(second.Id, true, Today.AddDays(200)));
        doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Ok, false, (DateOnly?)Today.AddDays(200)), (doc.State, doc.Pending, doc.ExpiresOn));
        Assert.Equal(w.Id["ayse"], Assert.Single(await Notes(w, NotificationType.DocumentAccepted)).UserId);
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("yetkili", new DecideDocumentFileCommand(second.Id, true)));

        // Bekleyen yeni dosya geçerli belgeyi bozmaz; kabul edilince eskisi "önceki" olur.
        var third = await Send(w, "ayse", type, 4, Today.AddDays(500));
        doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Ok, true, (DateOnly?)Today.AddDays(200)), (doc.State, doc.Pending, doc.ExpiresOn));
        Assert.Equal(Today.AddDays(500), doc.Files.Single(f => f.Status == DocumentFileStatus.Pending).ProposedExpiresOn);
        await w.SendAsync("yetkili", new DecideDocumentFileCommand(third.Id, true, Today.AddDays(500)));
        doc = await Doc(w, "ayse", type);
        Assert.Equal((third.Id, second.Id), (doc.Files.Single().Id, doc.Previous.Single().Id));
    }

    [Fact]
    public async Task Yetkili_Yoksa_Ya_Da_Sahip_Yurutuyorsa_Bildirim_Sahibe()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        await Send(w, "bos", type);   // özel roldekine yalnız yönetici karar verir, onun da izni yok
        Assert.Equal(w.Id["sahip"], Assert.Single(await Notes(w, NotificationType.DocumentSubmitted)).UserId);
        await w.DbAsync(async db => { (await db.Users.SingleAsync(u => u.Id == w.Id["sahip"])).RunsDailyWork = true; await db.SaveChangesAsync(); });
        await Send(w, "ayse", type);
        var ids = (await Notes(w, NotificationType.DocumentSubmitted)).Where(n => n.RelatedEntityId == w.Id["ayse"]).Select(n => n.UserId);
        Assert.Equal(new[] { w.Id["sahip"], w.Id["yetkili"] }.Order(), ids.Order());
    }

    [Fact]
    public async Task Personel_Yalniz_Kendinden_Isteneni_Gonderir_Ve_Bekleyenini_Geri_Ceker()
    {
        using var w = await FileWorld.CreateAsync();
        var (bar, all) = (await Type(w, "Barista sertifikası", position: w.Bar), await Type(w));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "can", bar));
        var sent = await Send(w, "ayse", bar);
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("can", new UploadMyDocumentFileCommand(FileWorld.Pdf(2), "a.pdf", DocumentId: sent.DocumentId)));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => w.SendAsync("can", new DeleteDocumentFileCommand(sent.Id)));
        await w.SendAsync("ayse", new DeleteDocumentFileCommand(sent.Id));
        Assert.Empty(w.Disk());
        Assert.Equal(0, await w.DbAsync(db => db.StaffDocuments.CountAsync()));

        // Aynı dosya iki kez gelirse tek satır; kişi başına 10, belge başına 5 bekleyen.
        var one = await Send(w, "ayse", all, 1);
        Assert.Equal(one.Id, (await Send(w, "ayse", all, 1)).Id);
        for (var i = 2; i <= 5; i++) await Send(w, "ayse", all, i);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "ayse", all, 6));
        for (var i = 1; i <= 5; i++) await Send(w, "ayse", bar, i);
        var third = await Type(w, "Üçüncü");
        Assert.Contains("10", (await Assert.ThrowsAsync<InvalidOperationException>(() => Send(w, "ayse", third))).Message);
        Assert.Equal(10, w.Disk().Length);
    }

    [Fact]
    public async Task Yetkili_Yukler_Ek_Sayfa_Yeni_Surum_Elden_Aldim_Ve_Eksik_Say()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w, "İSG", expiry: true);
        var first = await Upload(w, "yetkili", "ayse", type, 1, newVersion: true, until: Today.AddDays(90));
        Assert.Equal(first.Id, (await Upload(w, "yetkili", "ayse", type, 1, newVersion: true)).Id);   // bağlantı koptu, yeniden
        var page = await Upload(w, "yetkili", "ayse", type, 2);
        var doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Ok, 2, (DateOnly?)Today.AddDays(90)), (doc.State, doc.Files.Count, doc.ExpiresOn));
        for (var i = 3; i <= 5; i++) await Upload(w, "yetkili", "ayse", type, i);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Upload(w, "yetkili", "ayse", type, 6));
        await Upload(w, "yetkili", "ayse", type, 6, newVersion: true);   // yeni sürüm: eski tarih taşınmaz
        doc = await Doc(w, "ayse", type);
        Assert.Equal((1, 5, (DateOnly?)null), (doc.Files.Count, doc.Previous.Count, doc.ExpiresOn));

        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("yetkili", new MarkDocumentCommand(w.Id["ayse"], type, false, null)));
        await w.SendAsync("yetkili", new SetDocumentExpiryCommand(doc.Id!.Value, Today.AddDays(-1)));
        Assert.Equal(DocumentState.Expired, (await Doc(w, "ayse", type)).State);
        // Son güncel dosya silinince eksik olur; öncekiler durur.
        await w.SendAsync("yetkili", new DeleteDocumentFileCommand(doc.Files.Single().Id));
        doc = await Doc(w, "ayse", type);
        Assert.Equal((DocumentState.Missing, (DateOnly?)null, 5), (doc.State, doc.ExpiresOn, doc.Previous.Count));
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("yetkili", new SetDocumentExpiryCommand(doc.Id!.Value, Today)));

        // Elden alındıysa dosya silinince de "var" kalır.
        await w.SendAsync("yetkili", new MarkDocumentCommand(w.Id["ayse"], type, true, Today.AddDays(10)));
        var again = await Upload(w, "yetkili", "ayse", type, 7);
        await w.SendAsync("yetkili", new DeleteDocumentFileCommand(again.Id));
        Assert.Equal((DocumentState.Expiring, true), ((await Doc(w, "ayse", type)).State, (await Doc(w, "ayse", type)).OnPaper));
        await w.SendAsync("yetkili", new MarkDocumentCommand(w.Id["ayse"], type, false, null));
        Assert.Equal(DocumentState.Missing, (await Doc(w, "ayse", type)).State);
    }

    [Fact]
    public async Task Baska_Belge_Kisiye_Ozel_Hassas_Ad_Alinmaz_Yalniz_O_Silinir()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        Task<DocumentFileDto> Titled(string title, int n)
            => w.SendAsync("yetkili", new UploadDocumentFileCommand(w.Id["ayse"], FileWorld.Pdf(n), "a.pdf", Title: title));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Titled("Sağlık raporu", 1));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Titled("x", 1));
        var one = await Titled("Ehliyet", 1);
        Assert.Equal(one.DocumentId, (await Titled(" EHLİYET ", 2)).DocumentId);
        var list = (await w.SendAsync("sahip", new PersonDocumentsQuery(w.Id["ayse"]))).Documents;
        Assert.Equal(["Sözleşme", "Ehliyet"], list.Select(d => d.Name));
        Assert.DoesNotContain((await w.SendAsync("sahip", new PersonDocumentsQuery(w.Id["can"]))).Documents, d => d.Name == "Ehliyet");
        // Kişiden istenen boş "başka belge": kişi kendisine açılana gönderir.
        await w.SendAsync("yetkili", new MarkDocumentCommand(w.Id["can"], null, false, null, Title: "Diploma"));
        var empty = (await w.SendAsync("can", new MyDocumentsQuery())).Single(d => d.Name == "Diploma");
        Assert.Equal((DocumentState.Missing, (Guid?)null), (empty.State, empty.TypeId));
        await w.SendAsync("can", new UploadMyDocumentFileCommand(FileWorld.Pdf(3), "d.pdf", DocumentId: empty.Id));

        var typed = await Upload(w, "yetkili", "ayse", type, 4);
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("yetkili", new DeleteDocumentCommand(typed.DocumentId)));
        await w.SendAsync("yetkili", new DeleteDocumentCommand(one.DocumentId));
        Assert.Equal(2, w.Disk().Length);
    }

    [Theory]
    [InlineData("<html><script>alert(1)</script></html>")]
    [InlineData("<svg xmlns=\"http://www.w3.org/2000/svg\"/>")]
    [InlineData("  <!DOCTYPE html>%PDF-1.7")]
    [InlineData("MZ sahte pdf")]
    [InlineData("")]
    public async Task Icerigi_Uymayan_Dosya_Alinmaz(string content)
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        await Assert.ThrowsAsync<ValidationException>(() => w.SendAsync("ayse",
            new UploadMyDocumentFileCommand(Encoding.UTF8.GetBytes(content), "a.pdf", type)));
        Assert.Empty(w.Disk());
    }

    [Fact]
    public async Task Tur_Icerikten_Ad_Temizlenir_Boyut_Ve_Kota_Sinirli()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        var jpeg = new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3 };
        var file = await w.SendAsync("ayse", new UploadMyDocumentFileCommand(jpeg, "..\\..\\etc/\u202Egizli\"<>.html", type));
        Assert.Equal(("gizli.jpg", "image/jpeg", 7L), (file.Name, file.ContentType, file.Size));
        Assert.Equal(120, DocumentContent.CleanName(new string('a', 400) + ".pdf", ".pdf").Length);
        Assert.Equal("belge.pdf", DocumentContent.CleanName(null, ".pdf"));
        Assert.Equal("image/png", DocumentContent.Sniff([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])!.Value.ContentType);
        Assert.Equal("image/webp", DocumentContent.Sniff("RIFF1234WEBP"u8)!.Value.ContentType);
        Assert.Equal("application/pdf", DocumentContent.Sniff("çöp\n%PDF-1.4"u8)!.Value.ContentType);

        var big = new byte[DocumentContent.MaxBytes + 1];
        jpeg.CopyTo(big, 0);
        var error = await Assert.ThrowsAsync<ValidationException>(() => w.SendAsync("ayse", new UploadMyDocumentFileCommand(big, "b.jpg", type)));
        Assert.Contains("10 MB", error.Message);

        await w.DbAsync(async db => { (await db.DocumentFiles.SingleAsync()).Size = DocumentContent.TenantQuotaBytes - 10; await db.SaveChangesAsync(); });
        Assert.Contains("1 GB", (await Assert.ThrowsAsync<InvalidOperationException>(() => Upload(w, "sahip", "ayse", type))).Message);
        Assert.Single(w.Disk());
    }

    [Fact]
    public async Task Diskte_Sifreli_Bozulmus_Ya_Da_Yeri_Degismis_Dosya_Acilmaz_Yol_Disina_Cikilamaz()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        var file = await Upload(w, "sahip", "ayse", type);
        var path = Assert.Single(w.Disk());
        var raw = await File.ReadAllBytesAsync(path);
        Assert.DoesNotContain("GIZLI-METIN", Encoding.ASCII.GetString(raw));
        Assert.DoesNotContain("ayse", path[w.Folder.Length..]);
        var content = await w.SendAsync("sahip", new DocumentFileQuery(file.Id));
        Assert.Equal(FileWorld.Pdf(), content.Content);
        Assert.Equal(("a.pdf", "application/pdf"), (content.Name, content.ContentType));

        var store = w.Services.CreateScope().ServiceProvider.GetRequiredService<EncryptedDocumentStore>();
        var key = Path.GetRelativePath(w.Folder, path).Replace('\\', '/');
        await Assert.ThrowsAsync<InvalidDataException>(() => store.ReadAsync(w.OtherTenant, key, default));
        File.Copy(path, path + "x");
        await Assert.ThrowsAsync<InvalidDataException>(() => store.ReadAsync(w.Tenant, key + "x", default));
        foreach (var bad in new[] { "../x", "a/../../x", "/etc/passwd" })
            await Assert.ThrowsAsync<InvalidOperationException>(() => store.ReadAsync(w.Tenant, bad, default));

        raw[^1] ^= 1;
        await File.WriteAllBytesAsync(path, raw);
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new DocumentFileQuery(file.Id)));
        await File.WriteAllBytesAsync(path, [1, 2, 3]);
        await Assert.ThrowsAsync<InvalidOperationException>(() => w.SendAsync("sahip", new DocumentFileQuery(file.Id)));
    }

    [Fact]
    public async Task Tur_Ve_Kisi_Silinince_Diskte_Dosya_Kalmaz()
    {
        using var w = await FileWorld.CreateAsync();
        var (a, b) = (await Type(w), await Type(w, "İkinci"));
        await Upload(w, "sahip", "ayse", a);
        await Upload(w, "sahip", "ayse", b, 2);
        await Send(w, "can", b, 3);
        await w.SendAsync("sahip", new DeleteDocumentTypeCommand(a));
        Assert.Equal(2, w.Disk().Length);

        await w.SendAsync("sahip", new DeactivateStaffCommand(w.Id["ayse"]));
        await w.SendAsync("sahip", new EraseStaffCommand(w.Id["ayse"]));
        Assert.Single(w.Disk());
        Assert.Equal(1, await w.DbAsync(db => db.DocumentFiles.CountAsync()));
    }

    [Fact]
    public async Task Basarisiz_Istekte_Yazilan_Dosya_Silinir_Kaydi_Olan_Kalir()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        await Upload(w, "sahip", "ayse", type);
        var kept = await w.DbAsync(db => db.DocumentFiles.Select(f => f.StorageKey).SingleAsync());
        await using var scope = w.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<IDocumentStore>();
        var trash = new DocumentTrash();
        var orphan = await store.SaveAsync(w.Tenant, FileWorld.Pdf(), default);
        trash.Written.AddRange([orphan, kept]);
        trash.Obsolete.Add(kept);   // istek başarısız: silinecekler de silinmez
        var behavior = new DocumentCleanupBehavior<object, int>(trash, scope.ServiceProvider,
            NullLogger<DocumentCleanupBehavior<object, int>>.Instance);
        await Assert.ThrowsAsync<IOException>(() => behavior.Handle(new object(), _ => throw new IOException("kayıt olmadı"), default));
        Assert.EndsWith(kept.Split('/')[1], Assert.Single(w.Disk()));
    }

    [Fact]
    public async Task Yetim_Dosya_Bir_Gun_Sonra_Silinir()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w);
        await Upload(w, "sahip", "ayse", type);
        await using var scope = w.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<EncryptedDocumentStore>();
        await store.SaveAsync(w.Tenant, FileWorld.Pdf(2), default);
        File.WriteAllText(Path.Combine(w.Folder, "yarim.tmp"), "x");
        await w.DbAsync(async db =>
        {
            var cleanup = new DocumentCleanup(db, store);
            Assert.Equal(0, await cleanup.RunAsync(DateTime.UtcNow, default));
            Assert.Equal(2, await cleanup.RunAsync(DateTime.UtcNow.AddDays(2), default));
        });
        Assert.Single(w.Disk());
    }

    [Fact]
    public async Task Baska_Belgenin_Suresi_De_Hatirlatilir_Gonderilen_Bekleyen_Hatirlatilmaz()
    {
        using var w = await FileWorld.CreateAsync();
        var type = await Type(w, "İSG", expiry: true);
        await w.SendAsync("sahip", new UploadDocumentFileCommand(w.Id["ayse"], FileWorld.Pdf(), "a.pdf", Title: "Ehliyet", ExpiresOn: Today.AddDays(5)));
        await Send(w, "can", type, 2, Today.AddDays(5));
        await w.DbAsync(db => ReminderSweep.RunAsync(db, Today.ToDateTime(new TimeOnly(11, 0), DateTimeKind.Utc), default));
        var notes = await Notes(w, NotificationType.DocumentExpiring);
        Assert.Equal(new[] { w.Id["sahip"], w.Id["ayse"] }.Order(), notes.Select(n => n.UserId).Order());
        Assert.All(notes, n => Assert.Contains("Ehliyet", n.Message));
    }
}
