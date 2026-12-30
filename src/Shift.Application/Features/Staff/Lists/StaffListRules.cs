using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Documents;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Lists;

public record StaffListStepDto(Guid? Id, string Title, string? Note, bool Done, DateTime? DoneAt, string? DoneByName, bool Auto, string? Target);

// İşe giriş ve çıkış listesinin ortak kuralları: şablon, açılış ve sistemden okunan (otomatik) satırlar.
public static class StaffListRules
{
    public static IReadOnlyList<(string Title, string? Note)> Suggested(StaffListKind kind) => kind == StaffListKind.Entry
        ? [("SGK girişi yapıldı", "En geç işe başlamadan bir gün önce"), ("Sözleşme imzalandı", null),
           ("Kıyafet ve ekipman verildi", null), ("İşyeri ve kurallar anlatıldı", null)]
        : [("SGK çıkışı yapıldı", "En geç 10 gün içinde"), ("Anahtar, kıyafet ve ekipman geri alındı", null),
           ("Son ödemesi hesaplandı", null), ("Çıkış belgeleri imzalandı", null)];

    // Oturumdaki işletme (Tenants tablosunda süzgeç yoktur; kullanıcılar süzülür).
    public static Task<Tenant?> TenantAsync(IShiftDbContext db, CancellationToken ct)
        => db.Tenants.FirstOrDefaultAsync(t => db.Users.Any(u => u.TenantId == t.Id), ct);

    public static async Task<(List<(Guid? Id, string Title, string? Note)> Items, bool IsSuggested)> TemplateAsync(
        IShiftDbContext db, StaffListKind kind, CancellationToken ct)
    {
        var tenant = await TenantAsync(db, ct);
        var edited = tenant is not null && (kind == StaffListKind.Entry ? tenant.EntryListEdited : tenant.ExitListEdited);
        if (!edited) return (Suggested(kind).Select(s => ((Guid?)null, s.Title, s.Note)).ToList(), true);
        var items = await db.StaffListTemplateItems.Where(i => i.Kind == kind).OrderBy(i => i.SortOrder).ToListAsync(ct);
        return (items.Select(i => ((Guid?)i.Id, i.Title, i.Note)).ToList(), false);
    }

    // Satırlar şablondan kopyalanır: şablon sonradan değişse de açık liste değişmez. Kaydetmek çağırana aittir.
    public static StaffList Add(IShiftDbContext db, Guid userId, StaffListKind kind, DateOnly? leavingOn,
        IEnumerable<(Guid? Id, string Title, string? Note)> template)
    {
        var list = new StaffList { UserId = userId, Kind = kind, LeavingOn = leavingOn };
        db.StaffLists.Add(list);
        db.StaffListSteps.AddRange(template.Select((s, i) => new StaffListStep { StaffListId = list.Id, Title = s.Title, Note = s.Note, SortOrder = i }));
        return list;
    }

    // Ekipten çıkan kişi: çıkış listesi açılır (yoksa). Yazılan son gün geçerliyse ayrıldığı gün olur;
    // değilse boş kalır ve sorulur, tahmin edilmez.
    public static async Task OnDeactivateAsync(IShiftDbContext db, User user, CancellationToken ct)
    {
        if (await db.UserRoles.AnyAsync(r => r.UserId == user.Id && r.Role.Type == RoleType.Owner, ct)) return;
        var list = await db.StaffLists.FirstOrDefaultAsync(l => l.UserId == user.Id && l.Kind == StaffListKind.Exit && l.ClosedAt == null, ct);
        if (list is null)
        {
            Add(db, user.Id, StaffListKind.Exit, null, (await TemplateAsync(db, StaffListKind.Exit, ct)).Items);
            return;
        }
        if (list.LeavingOn is not { } day || day > DateOnly.FromDateTime(BusinessTime.Now()) || day < user.EmploymentStartDate) return;
        var after = day.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        if (!await db.TimeClocks.AnyAsync(t => t.UserId == user.Id && t.CheckInTime >= after, ct))
            user.EmploymentEndDate = day;
    }

    // Kişi döndü: açık çıkış listesi geçmişe geçer.
    public static async Task OnReactivateAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
    {
        foreach (var l in await db.StaffLists.Where(l => l.UserId == userId && l.Kind == StaffListKind.Exit && l.ClosedAt == null).ToListAsync(ct))
            (l.ClosedAt, l.UpdatedAt) = (DateTime.UtcNow, DateTime.UtcNow);
    }

    // Otomatik satırlar kaydedilmez: her okuyuşta sistemden hesaplanır, elle işaretlenmez.
    // Kişi başına; belge satırı yalnız "Belgeler" izinliye, avans satırı yalnız ücret izinliye.
    public static async Task<Dictionary<Guid, Func<StaffList, List<StaffListStepDto>>>> AutoStepsAsync(
        IShiftDbContext db, AccessScope me, IReadOnlyCollection<Guid> userIds, CancellationToken ct)
    {
        var people = await db.Users.Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, HasPassword = u.PasswordHash != string.Empty,
                Left = !u.IsActive && (u.PasswordHash != string.Empty || u.ErasedAt != null || u.DeactivatedAt != null), u.PositionId, u.EmploymentStartDate, u.EmploymentEndDate })
            .ToListAsync(ct);
        var types = me.Can(Permission.Documents) ? await DocumentReader.TypesAsync(db, ct) : [];
        var docs = (types.Count > 0 ? await DocumentReader.RowsAsync(db, userIds, ct) : []).ToLookup(d => d.UserId);
        var waiting = me.SeesPay
            ? (await db.PayItems.Where(p => userIds.Contains(p.UserId) && p.Status == PayItemStatus.Requested).Select(p => p.UserId).ToListAsync(ct)).ToHashSet()
            : null;
        var today = DateOnly.FromDateTime(BusinessTime.Now());

        return people.ToDictionary(p => p.Id, p => (Func<StaffList, List<StaffListStepDto>>)(list =>
        {
            var rows = new List<StaffListStepDto>();
            void Row(string title, bool done, string target) => rows.Add(new(null, title, null, done, null, null, true, target));
            if (list.Kind == StaffListKind.Entry)
            {
                Row("Hesabını açtı", p.HasPassword, "info");
                Row("Pozisyonu seçildi", p.PositionId != null, "info");
                Row("İşe giriş tarihi yazıldı", p.EmploymentStartDate != null, "info");
                var wanted = DocumentReader.States(types, p.PositionId, docs[p.Id], today).Where(s => s.TypeId != null).ToList();
                if (wanted.Count > 0)
                {
                    var missing = wanted.Count(s => s.State is DocumentState.Missing or DocumentState.Pending or DocumentState.Expired);
                    Row(missing == 0 ? "İstenen belgeler tamam" : $"İstenen belgeler tamam ({missing} eksik)", missing == 0, "documents");
                }
            }
            else
            {
                Row("Ayrıldığı gün yazıldı", p.EmploymentEndDate != null || (!p.Left && list.LeavingOn != null), "info");
                if (waiting != null) Row("Bekleyen avans/kesinti isteği kalmadı", !waiting.Contains(p.Id), "payroll");
                Row("Hesabı kapatıldı", p.Left, "info");
            }
            return rows;
        }));
    }
}
