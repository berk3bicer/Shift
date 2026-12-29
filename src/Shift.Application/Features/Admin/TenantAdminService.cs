using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Subscription;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Admin;

public record AdminTenantDto(
    Guid Id, string Name, BusinessType Type, DateTime CreatedAt,
    string? OwnerName, string? OwnerEmail, bool OwnerVerified,
    string? OwnerPhone, int Branches, int People, decimal Monthly, DateTime? LastSeenAt, SubscriptionStatus Status,
    SetupProgress Setup, DateOnly? CallBackOn, List<AttentionReason> Attention,
    DateTime? KvkkAcceptedAt, string? KvkkVersion);

// Kurulum adımları: yalnız "yapıldı mı". Kim, ne zaman, kaç saat bilgisi yönetim ekranına çıkmaz.
public record SetupProgress(bool EmailVerified, bool Branch, bool Team, bool Schedule, bool ClockIn)
{
    public bool Done => EmailVerified && Branch && Team && Schedule && ClockIn;
}

public record AdminNoteDto(Guid Id, string Text, string By, DateTime CreatedAt);

public record AdminMessageDto(
    Guid Id, Guid TenantId, string TenantName, string From, FeedbackKind Kind, string Text, DateTime CreatedAt, DateTime? HandledAt);

// TenantId ve TenantName: kod kullanılmadıysa ya da işletme silindiyse boş.
public record AdminCardCodeDto(Guid Id, string Code, int Days, DateTime? UsedAt, Guid? TenantId, string? TenantName, DateTime? SeenAt,
    string? Note, bool MarkedByHand); // kullanıldı ama hiçbir işletmeye bağlı değil: kurucu elle işaretledi

public record AdminPriceRequestDto(
    Guid Id, string Name, string Business, string Email, string? Phone, int People, int Branches,
    BusinessType Type, PriceNeed Needs, string? Message, DateTime CreatedAt, DateTime? HandledAt);

public record AdminHistoryDto(List<AdminEventDto> Events, List<AdminNoteDto> Notes, List<AdminMessageDto> Messages);

public record AdminEventDto(
    Guid Id, SubscriptionEventType Type, int? Days, int? Months, decimal? Amount,
    DateTime EndsAt, string? Note, string By, DateTime CreatedAt);

// Kurucunun yönetim ekranı. İşletme oturumlarının geçtiği MediatR hattında DEĞİL: oradaki yetki
// tablosu işletme rollerini bilir. Tek kapı AdminController'daki ayrı giriş (Admin şeması).
// İşletme bağlamı olmadığından sorgular filtresizdir; ücret burada OKUNMAZ; vardiya ve
// puantajdan yalnız "hiç var mı" sorulur (kurulum adımları).
public class TenantAdminService
{
    private readonly IShiftDbContext _db;

    public TenantAdminService(IShiftDbContext db) => _db = db;

    public async Task<List<AdminTenantDto>> ListAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var tenants = await _db.Tenants.AsNoTracking().OrderByDescending(t => t.CreatedAt).ToListAsync(ct);
        var owners = (await _db.UserRoles.IgnoreQueryFilters().Where(ur => ur.Role.Type == RoleType.Owner)
                .OrderBy(ur => ur.User.CreatedAt)
                .Select(ur => new { ur.TenantId, ur.UserId, ur.User.FullName, ur.User.Email, ur.User.EmailVerifiedAt, ur.User.PhoneNumber }).ToListAsync(ct))
            .ToLookup(o => o.TenantId);
        var ownerIds = owners.SelectMany(g => g.Select(o => o.UserId)).ToList();
        var consents = (await _db.ConsentRecords.IgnoreQueryFilters().Where(c => ownerIds.Contains(c.UserId))
                .OrderByDescending(c => c.CreatedAt).Select(c => new { c.UserId, c.CreatedAt, c.TextVersion }).ToListAsync(ct))
            .ToLookup(c => c.UserId);
        var branches = (await _db.Branches.IgnoreQueryFilters()
                .Select(b => new
                {
                    b.TenantId,
                    People = _db.UserBranches.IgnoreQueryFilters().Count(ub => ub.BranchId == b.Id && ub.User.IsActive)
                }).ToListAsync(ct))
            .ToLookup(b => b.TenantId);
        var people = await _db.Users.IgnoreQueryFilters().Where(u => u.IsActive)
            .GroupBy(u => u.TenantId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        // Panel açıkken oturum 15 dakikada bir yenilenir: son yenileme = son kullanım.
        var seen = await _db.RefreshTokens.IgnoreQueryFilters()
            .GroupBy(r => r.TenantId).Select(g => new { g.Key, At = g.Max(r => r.CreatedAt) }).ToDictionaryAsync(x => x.Key, x => x.At, ct);
        // Ekip: sahip dışında biri eklendi mi (daveti bekleyen de sayılır).
        var teams = (await _db.Users.IgnoreQueryFilters().GroupBy(u => u.TenantId)
            .Where(g => g.Count() > 1).Select(g => g.Key).ToListAsync(ct)).ToHashSet();
        var scheduled = (await _db.Shifts.IgnoreQueryFilters().Where(s => s.Status != ShiftStatus.Draft)
            .Select(s => s.TenantId).Distinct().ToListAsync(ct)).ToHashSet();
        var clocked = (await _db.TimeClocks.IgnoreQueryFilters()
            .Select(c => c.TenantId).Distinct().ToListAsync(ct)).ToHashSet();
        var talked = await _db.TenantNotes.IgnoreQueryFilters()
            .GroupBy(n => n.TenantId).Select(g => new { g.Key, At = g.Max(n => n.CreatedAt) }).ToDictionaryAsync(x => x.Key, x => x.At, ct);
        var messages = await _db.Feedbacks.IgnoreQueryFilters().Where(f => f.HandledAt == null)
            .GroupBy(f => f.TenantId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);

        return tenants.Select(t =>
        {
            var owner = owners[t.Id].FirstOrDefault();
            var consent = owner is null ? null : consents[owner.UserId].FirstOrDefault();
            var status = SubscriptionRules.Of(t, now);
            DateTime? lastSeen = seen.TryGetValue(t.Id, out var at) ? at : null;
            var setup = new SetupProgress(owner?.EmailVerifiedAt is not null, branches[t.Id].Any(),
                teams.Contains(t.Id), scheduled.Contains(t.Id), clocked.Contains(t.Id));
            var attention = AttentionRules.Of(new(t.CreatedAt, status, setup.Done, lastSeen,
                talked.TryGetValue(t.Id, out var note) ? note : null, t.CallBackOn, messages.GetValueOrDefault(t.Id)), now);
            return new AdminTenantDto(t.Id, t.Name, t.Type, t.CreatedAt,
                owner?.FullName, owner?.Email, owner?.EmailVerifiedAt is not null,
                owner?.PhoneNumber, branches[t.Id].Count(), people.GetValueOrDefault(t.Id), branches[t.Id].Sum(b => Pricing.MonthlyFor(b.People)),
                lastSeen, status, setup, t.CallBackOn, attention, consent?.CreatedAt, consent?.TextVersion);
        }).ToList();
    }

    public Task<List<AdminEventDto>> EventsAsync(Guid tenantId, CancellationToken ct)
        => _db.SubscriptionEvents.IgnoreQueryFilters().Where(e => e.TenantId == tenantId)
            .OrderByDescending(e => e.CreatedAt)
            .Select(e => new AdminEventDto(e.Id, e.Type, e.Days, e.Months, e.Amount, e.EndsAt, e.Note, e.By, e.CreatedAt))
            .ToListAsync(ct);

    // Gün ekler; eksi sayı yanlış girilen süreyi düzeltir. Ödeyen işletmede ödenmiş dönem,
    // denemedekinde deneme uzar.
    public async Task AddDaysAsync(Guid tenantId, int days, string? note, string by, CancellationToken ct)
    {
        if (days is 0 or < -366 or > 366)
            throw new InvalidOperationException("Gün sayısı -366 ile 366 arasında olmalı, 0 olamaz.");
        var t = await FindAsync(tenantId, ct);
        SubscriptionRules.AddDays(t, days, DateTime.UtcNow);
        await LogAsync(t, new() { Type = SubscriptionEventType.TimeAdded, Days = days, Note = note, By = by }, ct);
    }

    public async Task MarkPaidAsync(Guid tenantId, int months, decimal amount, string? note, string by, CancellationToken ct)
    {
        if (months is < 1 or > 24) throw new InvalidOperationException("Ay sayısı 1 ile 24 arasında olmalı.");
        if (amount is < 0 or > 9_999_999) throw new InvalidOperationException("Tutar geçersiz.");
        var t = await FindAsync(tenantId, ct);
        t.PaidUntil = SubscriptionRules.AfterPayment(t, months, DateTime.UtcNow);
        await LogAsync(t, new() { Type = SubscriptionEventType.Paid, Months = months, Amount = amount, Note = note, By = by }, ct);
    }

    public async Task SetSuspendedAsync(Guid tenantId, bool suspended, string? note, string by, CancellationToken ct)
    {
        var t = await FindAsync(tenantId, ct);
        if (t.IsActive != suspended) return; // zaten istenen durumda
        t.IsActive = !suspended;
        await LogAsync(t, new() { Type = suspended ? SubscriptionEventType.Suspended : SubscriptionEventType.Resumed, Note = note, By = by }, ct);
    }

    public async Task<AdminHistoryDto> HistoryAsync(Guid tenantId, CancellationToken ct)
        => new(await EventsAsync(tenantId, ct),
            await _db.TenantNotes.IgnoreQueryFilters().Where(n => n.TenantId == tenantId)
                .OrderByDescending(n => n.CreatedAt)
                .Select(n => new AdminNoteDto(n.Id, n.Text, n.By, n.CreatedAt)).ToListAsync(ct),
            await Messages(_db.Feedbacks.IgnoreQueryFilters().Where(f => f.TenantId == tenantId)).ToListAsync(ct));

    // Cevap bekleyen mesajlar, bütün işletmelerden.
    public Task<List<AdminMessageDto>> OpenMessagesAsync(CancellationToken ct)
        => Messages(_db.Feedbacks.IgnoreQueryFilters().Where(f => f.HandledAt == null)).ToListAsync(ct);

    private static IQueryable<AdminMessageDto> Messages(IQueryable<Feedback> q)
        => q.OrderByDescending(f => f.CreatedAt).Select(f => new AdminMessageDto(
            f.Id, f.TenantId, f.Tenant.Name, f.User.FullName, f.Kind, f.Text, f.CreatedAt, f.HandledAt));

    public async Task HandleMessageAsync(Guid id, CancellationToken ct)
    {
        var f = await _db.Feedbacks.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.Id == id, ct)
            ?? throw new KeyNotFoundException("Mesaj bulunamadı.");
        f.HandledAt ??= DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    // Siteden gelen fiyat istekleri: önce ulaşılmayanlar, her grupta yeni üstte.
    public Task<List<AdminPriceRequestDto>> PriceRequestsAsync(CancellationToken ct)
        => _db.PriceRequests.AsNoTracking().OrderBy(r => r.HandledAt != null).ThenByDescending(r => r.CreatedAt)
            .Select(r => new AdminPriceRequestDto(r.Id, r.Name, r.Business, r.Email, r.Phone, r.People, r.Branches,
                r.Type, r.Needs, r.Message, r.CreatedAt, r.HandledAt)).ToListAsync(ct);

    public async Task SetPriceRequestHandledAsync(Guid id, bool handled, CancellationToken ct)
    {
        var r = await FindPriceRequestAsync(id, ct);
        r.HandledAt = handled ? r.HandledAt ?? DateTime.UtcNow : null;
        await _db.SaveChangesAsync(ct);
    }

    public async Task DeletePriceRequestAsync(Guid id, CancellationToken ct)
    {
        _db.PriceRequests.Remove(await FindPriceRequestAsync(id, ct));
        _db.DeletionRecords.Add(new DeletionRecord { Kind = DeletionKind.PriceRequest, PersonId = id });
        await _db.SaveChangesAsync(ct);
    }

    private async Task<PriceRequest> FindPriceRequestAsync(Guid id, CancellationToken ct)
        => await _db.PriceRequests.FirstOrDefaultAsync(r => r.Id == id, ct) ?? throw new KeyNotFoundException("İstek bulunamadı.");

    // Önce kullanılanlar (yeni üstte), sonra duranlar.
    public async Task<List<AdminCardCodeDto>> CardCodesAsync(CancellationToken ct)
    {
        var codes = await _db.CardCodes.AsNoTracking().ToListAsync(ct);
        var names = await _db.Tenants.AsNoTracking()
            .Where(t => _db.CardCodes.Any(c => c.UsedByTenantId == t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.Name, ct);
        return codes.OrderByDescending(c => c.UsedAt).ThenBy(c => c.Code, StringComparer.Ordinal)
            .Select(c =>
            {
                var name = c.UsedByTenantId is { } id ? names.GetValueOrDefault(id) : null;
                return new AdminCardCodeDto(c.Id, c.Code, c.Days, c.UsedAt, name is null ? null : c.UsedByTenantId, name, c.SeenAt,
                    c.Note, c.UsedAt is not null && c.UsedByTenantId is null);
            }).ToList();
    }

    // Yalnız ekranda görülen kimlikler işaretlenir: arada gelen yeni kullanım "Yeni" kalır.
    public async Task MarkCardCodesSeenAsync(IReadOnlyCollection<Guid>? ids, CancellationToken ct)
    {
        if (ids is null || ids.Count == 0) return;
        if (ids.Count > 500) throw new InvalidOperationException("Tek seferde en çok 500 kod işaretlenir.");
        var codes = await _db.CardCodes.Where(c => ids.Contains(c.Id) && c.UsedAt != null && c.SeenAt == null).ToListAsync(ct);
        var now = DateTime.UtcNow;
        foreach (var code in codes) code.SeenAt = now;
        await _db.SaveChangesAsync(ct);
    }

    public async Task AddCardCodeAsync(string? code, int days, CancellationToken ct)
    {
        // Türkçe harf sessizce düşüp başka bir koda dönüşmesin.
        if ((code ?? "").Any(ch => char.IsLetterOrDigit(ch) && !char.IsAsciiLetterOrDigit(ch)))
            throw new InvalidOperationException("Kodda Türkçe harf olmaz. İngilizce harf ve rakam kullan.");
        var text = CardCodeText.Normalize(code);
        if (text.Length is < 6 or > 16)
            throw new InvalidOperationException("Kod 6 ile 16 karakter arasında olmalı.");
        if (days is < 1 or > 365)
            throw new InvalidOperationException("Gün sayısı 1 ile 365 arasında olmalı.");
        if (await _db.CardCodes.AnyAsync(c => c.Code == text, ct))
            throw new InvalidOperationException("Bu kod zaten var.");
        _db.CardCodes.Add(new CardCode { Code = text, Days = days });
        await _db.SaveChangesAsync(ct);
    }

    // Yalnız kodun durumu değişir. Bir işletmenin kodla aldığı günler ve "kod kullandı" kaydı yerinde kalır.
    public async Task SetCardCodeUsedAsync(Guid id, bool used, CancellationToken ct)
    {
        var code = await FindCardCodeAsync(id, ct);
        if (code.UsedAt is not null == used) return;
        code.UsedAt = used ? DateTime.UtcNow : null;
        code.SeenAt = code.UsedAt; // elle işaretlenen "Yeni" sayılmaz
        code.UsedByTenantId = null;
        await SaveCardCodeAsync(ct);
    }

    // Kurucunun notu ("X işletmesine verildi"). Boş metin notu siler; kod kullanılınca not yerinde kalır.
    public async Task SetCardCodeNoteAsync(Guid id, string? note, CancellationToken ct)
    {
        var text = note?.Trim();
        if (text?.Length > 200) throw new InvalidOperationException("Not en çok 200 karakter olabilir.");
        var code = await FindCardCodeAsync(id, ct);
        if (string.IsNullOrEmpty(text)) LogNoteDeletion(code);
        code.Note = string.IsNullOrEmpty(text) ? null : text;
        code.UpdatedAt = DateTime.UtcNow; // notun saklama süresi buradan sayılır
        await SaveCardCodeAsync(ct);
    }

    public async Task DeleteCardCodeAsync(Guid id, CancellationToken ct)
    {
        var code = await FindCardCodeAsync(id, ct);
        if (code.UsedAt is not null)
            throw new InvalidOperationException("Kullanılmış kod silinmez.");
        LogNoteDeletion(code);
        _db.CardCodes.Remove(code);
        await SaveCardCodeAsync(ct);
    }

    private void LogNoteDeletion(CardCode code)
    {
        if (code.Note is not null) _db.DeletionRecords.Add(new DeletionRecord { Kind = DeletionKind.CardNote, PersonId = code.Id });
    }

    private async Task<CardCode> FindCardCodeAsync(Guid id, CancellationToken ct)
        => await _db.CardCodes.FirstOrDefaultAsync(c => c.Id == id, ct) ?? throw new KeyNotFoundException("Kod bulunamadı.");

    // Aynı anda bir işletme kodu kullanırsa onun kaydı kazanır.
    private async Task SaveCardCodeAsync(CancellationToken ct)
    {
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new InvalidOperationException("Kodun durumu az önce değişti. Sayfayı yenileyip tekrar bak.");
        }
    }

    // Görüşme notu. Tarih verilmezse "tekrar ara" kalkar: görüşme yapıldı, söz verilen gün kapandı.
    public async Task AddNoteAsync(Guid tenantId, string? text, DateOnly? callBackOn, string by, CancellationToken ct)
    {
        var t = await FindAsync(tenantId, ct);
        text = text?.Trim();
        if (string.IsNullOrEmpty(text) || text.Length > 2000)
            throw new InvalidOperationException("Not 1 ile 2000 karakter arasında olmalı.");
        if (callBackOn < DateOnly.FromDateTime(BusinessTime.Now()))
            throw new InvalidOperationException("Tekrar arama günü geçmişte olamaz.");
        t.CallBackOn = callBackOn;
        _db.TenantNotes.Add(new TenantNote { TenantId = tenantId, Text = text, By = by });
        await _db.SaveChangesAsync(ct);
    }

    public async Task SetPhoneAsync(Guid tenantId, string? phone, CancellationToken ct)
    {
        if (!PhoneNumbers.IsValid(phone)) throw new InvalidOperationException(PhoneNumbers.Error);
        // Listede görünen sahiple aynı kişi: ilk açılan sahip hesabı.
        var owner = await _db.UserRoles.IgnoreQueryFilters()
            .Where(ur => ur.TenantId == tenantId && ur.Role.Type == RoleType.Owner)
            .OrderBy(ur => ur.User.CreatedAt).Select(ur => ur.User).FirstOrDefaultAsync(ct)
            ?? throw new KeyNotFoundException("İşletmenin sahibi bulunamadı.");
        owner.PhoneNumber = PhoneNumbers.Clean(phone);
        await _db.SaveChangesAsync(ct);
    }

    private async Task<Tenant> FindAsync(Guid id, CancellationToken ct)
        => await _db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new KeyNotFoundException("İşletme bulunamadı.");

    private async Task LogAsync(Tenant t, SubscriptionEvent e, CancellationToken ct)
    {
        e.TenantId = t.Id;
        e.EndsAt = SubscriptionRules.End(t);
        e.Note = string.IsNullOrWhiteSpace(e.Note) ? null : e.Note.Trim() is { Length: > 500 } s ? s[..500] : e.Note.Trim();
        _db.SubscriptionEvents.Add(e);
        await _db.SaveChangesAsync(ct);
    }
}
