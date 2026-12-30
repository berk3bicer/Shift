using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Documents;

// FileCount: silme onayında yazar, yalnız sahibe dolu gelir.
public record DocumentTypeDto(Guid Id, string Name, Guid? PositionId, string? PositionName, bool HasExpiry, bool WarnOnSchedule, int FileCount = 0);

public record DocumentBoardQuery(Guid BranchId) : IRequest<DocumentBoardDto>;
public record DocumentBoardDto(IReadOnlyList<DocumentTypeDto> Types, IReadOnlyList<DocumentPersonDto> People);
// Documents: kişiden beklenen her belge için bir satır.
public record DocumentPersonDto(Guid UserId, string Name, string? PositionName, IReadOnlyList<DocumentStateDto> Documents);
// Bekleyen dosya, eldeki geçerli belgeyi bozmaz: State Ok kalır, Pending true gelir.
public record DocumentStateDto(Guid? Id, Guid? TypeId, string Name, DocumentState State, DateOnly? ExpiresOn,
    bool OnPaper, bool Pending, int FileCount, bool HasExpiry);
public enum DocumentState { Missing = 0, Ok = 1, Expiring = 2, Expired = 3, Pending = 4 }

public record MyDocumentsQuery : IRequest<IReadOnlyList<DocumentDetailDto>>;

public record SaveDocumentTypeCommand(Guid? Id, string Name, Guid? PositionId, bool HasExpiry, bool WarnOnSchedule) : IRequest<Guid>;
public record DeleteDocumentTypeCommand(Guid Id) : IRequest;
// Elden alındı / eksik say. Belge TypeId, DocumentId ya da (başka belge) Title ile gösterilir.
public record MarkDocumentCommand(Guid UserId, Guid? TypeId, bool Received, DateOnly? ExpiresOn, Guid? DocumentId = null, string? Title = null) : IRequest;

// Çizelge: o hafta vardiyası olup "çizelgede uyar" denen belgesi eksik ya da süresi dolmuş kişiler.
public record ScheduleDocumentsQuery(Guid BranchId, DateTime From, DateTime To) : IRequest<IReadOnlyList<ScheduleDocumentDto>>;
public record ScheduleDocumentDto(Guid TypeId, string Name, IReadOnlyList<string> People);

public class SaveDocumentTypeValidator : AbstractValidator<SaveDocumentTypeCommand>
{
    public SaveDocumentTypeValidator()
    {
        RuleFor(x => x.Name).Must(n => n?.Trim().Length is >= 2 and <= 80).WithMessage("Belgenin adı 2 ile 80 karakter arasında olmalı.");
        RuleFor(x => x.Name).Must(n => !DocumentRules.IsSensitive(n))
            .WithMessage(DocumentRules.SensitiveMessage);
    }
}

public static class DocumentRules
{
    public const int SoonDays = 30;
    public const string SensitiveMessage = "Sağlık ve sabıka bilgisi özel nitelikli kişisel veridir, burada takip edilmez.";

    private static readonly string[] Sensitive =
        ["sağlık", "saglik", "hastalık", "hastane", "muayene", "portör", "portor", "aşı", "kan grubu", "tahlil", "gebelik", "engelli", "adli sicil", "sabıka", "sabika"];

    // "İş sağlığı ve güvenliği eğitimi" bir sağlık verisi değildir.
    public static bool IsSensitive(string? name)
    {
        var n = (name ?? "").ToLower(new System.Globalization.CultureInfo("tr-TR"));
        return !n.Contains("güvenli") && Sensitive.Any(s => s == "aşı" ? n.Split(' ', '-').Any(w => w is "aşı" or "aşısı") : n.Contains(s));
    }

    public static DocumentState StateOf(DateOnly? expiresOn, DateOnly today)
        => expiresOn is not { } d ? DocumentState.Ok
            : d < today ? DocumentState.Expired
            : d <= today.AddDays(SoonDays) ? DocumentState.Expiring
            : DocumentState.Ok;
}

// Bir belge kaydının ekranlara yeten özeti.
public record DocumentRow(Guid Id, Guid UserId, Guid? TypeId, string? Title, bool OnPaper, DateOnly? ExpiresOn, DateTime CreatedAt,
    int Accepted, int Pending, int Files)
{
    // Elden alındıysa ya da kabul edilmiş güncel dosyası varsa belge "var"dır.
    public bool Present => OnPaper || Accepted > 0;
}

// Belge durumunun tek hesabı: Belgeler sayfası, kişi sayfası, Belgelerim ve giriş listesi buradan okur.
public static class DocumentReader
{
    public static Task<List<DocumentTypeDto>> TypesAsync(IShiftDbContext db, CancellationToken ct)
        => db.DocumentTypes.Where(t => t.IsActive).OrderBy(t => t.CreatedAt)
            .Select(t => new DocumentTypeDto(t.Id, t.Name, t.PositionId, t.Position != null ? t.Position.Name : null, t.HasExpiry, t.WarnOnSchedule, 0))
            .ToListAsync(ct);

    public static Task<List<DocumentRow>> RowsAsync(IShiftDbContext db, IReadOnlyCollection<Guid> userIds, CancellationToken ct)
        => db.StaffDocuments.Where(d => userIds.Contains(d.UserId))
            .Select(d => new DocumentRow(d.Id, d.UserId, d.TypeId, d.Title, d.OnPaper, d.ExpiresOn, d.CreatedAt,
                d.Files.Count(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null),
                d.Files.Count(f => f.Status == DocumentFileStatus.Pending && f.ReplacedAt == null),
                d.Files.Count(f => f.Status != DocumentFileStatus.Rejected && f.ReplacedAt == null)))
            .ToListAsync(ct);

    // Kişinin pozisyonundan beklenen belgeler (pozisyonu değişse de kaydı olan listede kalır), sonra başka belgeler.
    public static List<DocumentStateDto> States(List<DocumentTypeDto> types, Guid? positionId, IEnumerable<DocumentRow> rows, DateOnly today)
    {
        var own = rows.ToList();
        var byType = own.Where(r => r.TypeId != null).ToDictionary(r => r.TypeId!.Value);
        return types.Where(t => t.PositionId is null || t.PositionId == positionId || byType.ContainsKey(t.Id))
            .Select(t => State(byType.GetValueOrDefault(t.Id), t.Id, t.Name, t.HasExpiry, today))
            .Concat(own.Where(r => r.TypeId == null).OrderBy(r => r.CreatedAt).Select(r => State(r, null, r.Title ?? "", true, today)))
            .ToList();
    }

    private static DocumentStateDto State(DocumentRow? row, Guid? typeId, string name, bool hasExpiry, DateOnly today)
    {
        if (row is null) return new(null, typeId, name, DocumentState.Missing, null, false, false, 0, hasExpiry);
        var state = row.Present ? DocumentRules.StateOf(row.ExpiresOn, today)
            : row.Pending > 0 ? DocumentState.Pending : DocumentState.Missing;
        return new(row.Id, typeId, name, state, row.Present ? row.ExpiresOn : null, row.OnPaper, row.Pending > 0, row.Files, hasExpiry);
    }
}

public class DocumentHandlers :
    IRequestHandler<DocumentBoardQuery, DocumentBoardDto>,
    IRequestHandler<SaveDocumentTypeCommand, Guid>, IRequestHandler<DeleteDocumentTypeCommand>, IRequestHandler<MarkDocumentCommand>,
    IRequestHandler<ScheduleDocumentsQuery, IReadOnlyList<ScheduleDocumentDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly DocumentTrash _trash;

    public DocumentHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, DocumentTrash? trash = null)
    {
        _db = db;
        _currentUser = currentUser;
        _trash = trash ?? new DocumentTrash();
    }

    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());

    public async Task<DocumentBoardDto> Handle(DocumentBoardQuery r, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var types = await DocumentReader.TypesAsync(_db, ct);
        // Sahip olmayan yalnız karar verebildiği kişileri görür (kendisi dahil değildir).
        var decidable = me.SubordinateIds(_db);
        var people = await _db.Users
            .Where(UserStates.ActiveOrPending)
            .Where(u => _db.UserBranches.Any(b => b.UserId == u.Id && b.BranchId == r.BranchId)
                     && decidable.Contains(u.Id)
                     && !_db.UserRoles.Any(x => x.UserId == u.Id && (x.Role.Type == RoleType.Owner || x.Role.Type == RoleType.Supplier)))
            .OrderBy(u => u.FullName)
            .Select(u => new { u.Id, u.FullName, u.PositionId, Position = u.Position != null ? u.Position.Name : null }).ToListAsync(ct);
        var docs = (await DocumentReader.RowsAsync(_db, people.Select(p => p.Id).ToList(), ct)).ToLookup(d => d.UserId);
        if (me.IsOwner)
        {
            var counts = await _db.DocumentFiles.Where(f => f.StaffDocument.TypeId != null)
                .GroupBy(f => f.StaffDocument.TypeId!.Value).Select(g => new { g.Key, Count = g.Count() })
                .ToDictionaryAsync(g => g.Key, g => g.Count, ct);
            types = types.Select(t => t with { FileCount = counts.GetValueOrDefault(t.Id) }).ToList();
        }
        return new DocumentBoardDto(types, people.Select(p => new DocumentPersonDto(p.Id, p.FullName, p.Position,
            DocumentReader.States(types, p.PositionId, docs[p.Id], Today))).ToList());
    }

    public async Task<Guid> Handle(SaveDocumentTypeCommand r, CancellationToken ct)
    {
        var name = r.Name.Trim();
        if (r.PositionId is { } p && !await _db.Positions.AnyAsync(x => x.Id == p, ct)) throw new InvalidOperationException("Pozisyon bulunamadı.");
        if (await _db.DocumentTypes.AnyAsync(t => t.IsActive && t.Id != r.Id && t.Name.ToLower() == name.ToLower(), ct))
            throw new InvalidOperationException("Bu adda bir belge zaten var.");
        DocumentType type;
        if (r.Id is { } id)
        {
            type = await _db.DocumentTypes.FirstOrDefaultAsync(t => t.Id == id && t.IsActive, ct) ?? throw new InvalidOperationException("Belge bulunamadı.");
            type.UpdatedAt = DateTime.UtcNow;
            // Süre takibi kapatılınca eski son tarihler de silinir; yoksa görünmeyen bir tarih "süresi doldu" derdi.
            if (type.HasExpiry && !r.HasExpiry)
            {
                foreach (var d in await _db.StaffDocuments.Where(d => d.TypeId == id && d.ExpiresOn != null).ToListAsync(ct)) d.ExpiresOn = null;
                foreach (var f in await _db.DocumentFiles.Where(f => f.StaffDocument.TypeId == id && f.ProposedExpiresOn != null).ToListAsync(ct))
                    f.ProposedExpiresOn = null;
            }
        }
        else _db.DocumentTypes.Add(type = new DocumentType());
        (type.Name, type.PositionId, type.HasExpiry, type.WarnOnSchedule) = (name, r.PositionId, r.HasExpiry, r.WarnOnSchedule);
        await _db.SaveChangesAsync(ct);
        return type.Id;
    }

    // Belge artık istenmiyorsa kişisel kaydı ve dosyayı da tutmanın gerekçesi kalmaz: birlikte silinir.
    public async Task Handle(DeleteDocumentTypeCommand r, CancellationToken ct)
    {
        if (await _db.DocumentTypes.FirstOrDefaultAsync(t => t.Id == r.Id, ct) is not { } type) return;
        var files = await _db.DocumentFiles.Where(f => f.StaffDocument.TypeId == type.Id).ToListAsync(ct);
        _trash.Obsolete.AddRange(files.Select(f => f.StorageKey));
        _db.DocumentFiles.RemoveRange(files);
        _db.StaffDocuments.RemoveRange(await _db.StaffDocuments.Where(d => d.TypeId == type.Id).ToListAsync(ct));
        _db.DocumentTypes.Remove(type);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(MarkDocumentCommand r, CancellationToken ct)
    {
        var (doc, type, isNew) = await DocumentLookup.FindAsync(_db, r.UserId, r.DocumentId, r.TypeId, r.Title, ct);
        var hasExpiry = type?.HasExpiry ?? true;
        if (!r.Received)
        {
            // Başlıkla "eksik" işareti, kişiden istenen boş bir başka belge açar.
            if (!isNew)
            {
                if (doc.Files.Any(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null))
                    throw new InvalidOperationException("Önce dosyayı sil.");
                (doc.OnPaper, doc.ExpiresOn, doc.ReceivedAt, doc.ReceivedByUserId, doc.UpdatedAt) = (false, null, null, null, DateTime.UtcNow);
                if (doc.TypeId != null && doc.Files.Count == 0) _db.StaffDocuments.Remove(doc);
            }
            else if (doc.TypeId == null) _db.StaffDocuments.Add(doc);
            else return;
        }
        else
        {
            if (isNew) _db.StaffDocuments.Add(doc);
            else doc.UpdatedAt = DateTime.UtcNow;
            (doc.OnPaper, doc.ExpiresOn) = (true, hasExpiry ? r.ExpiresOn : null);
            (doc.ReceivedAt, doc.ReceivedByUserId) = (DateTime.UtcNow, _currentUser.GetUserId());
        }
        await _db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ScheduleDocumentDto>> Handle(ScheduleDocumentsQuery r, CancellationToken ct)
    {
        var types = await _db.DocumentTypes.Where(t => t.IsActive && t.WarnOnSchedule).OrderBy(t => t.Name).ToListAsync(ct);
        if (types.Count == 0) return [];
        var planned = await _db.Shifts
            .Where(s => s.BranchId == r.BranchId && s.UserId != null && s.StartTime >= r.From && s.StartTime < r.To && s.User!.IsActive
                     && !_db.UserRoles.Any(x => x.UserId == s.UserId && x.Role.Type == RoleType.Owner))
            .Select(s => new { Id = s.UserId!.Value, s.User!.FullName, s.User.PositionId, s.StartTime }).ToListAsync(ct);
        var ids = types.Select(t => t.Id).ToList();
        var docs = await _db.StaffDocuments
            .Where(d => d.TypeId != null && ids.Contains(d.TypeId.Value)
                && (d.OnPaper || d.Files.Any(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null)))
            .Select(d => new { d.TypeId, d.UserId, d.ExpiresOn }).ToListAsync(ct);
        // Hiç işaretlenmemiş belge türü henüz kullanılmıyor demektir: bütün ekibi "eksik" diye yazma.
        return types.Where(t => docs.Any(d => d.TypeId == t.Id)).Select(t => new ScheduleDocumentDto(t.Id, t.Name, planned
                .Where(p => (t.PositionId is null || t.PositionId == p.PositionId)
                    && !docs.Any(d => d.TypeId == t.Id && d.UserId == p.Id && (d.ExpiresOn is not { } until || until >= DateOnly.FromDateTime(p.StartTime))))
                .Select(p => p.FullName).Distinct().Order().ToList()))
            .Where(t => t.People.Count > 0).ToList();
    }
}

// TypeId, DocumentId ya da başlıkla gösterilen belgeyi bulur; yoksa (kaydedilmemiş) yenisini verir.
internal static class DocumentLookup
{
    private static readonly System.Globalization.CompareInfo Turkish = System.Globalization.CultureInfo.GetCultureInfo("tr-TR").CompareInfo;

    public static async Task<(StaffDocument Doc, DocumentType? Type, bool IsNew)> FindAsync(
        IShiftDbContext db, Guid userId, Guid? documentId, Guid? typeId, string? title, CancellationToken ct)
    {
        if (!await db.Users.AnyAsync(u => u.Id == userId && u.ErasedAt == null, ct)) throw new KeyNotFoundException("Kişi bulunamadı.");
        var mine = db.StaffDocuments.Include(d => d.Files).Include(d => d.Type).Where(d => d.UserId == userId);
        if (documentId is { } id)
        {
            var found = await mine.FirstOrDefaultAsync(d => d.Id == id, ct) ?? throw new KeyNotFoundException("Belge bulunamadı.");
            return (found, found.Type, false);
        }
        if (typeId is { } t)
        {
            var type = await db.DocumentTypes.FirstOrDefaultAsync(x => x.Id == t && x.IsActive, ct)
                ?? throw new KeyNotFoundException("Belge bulunamadı.");
            return await mine.FirstOrDefaultAsync(d => d.TypeId == t, ct) is { } found
                ? (found, type, false) : (new StaffDocument { TypeId = t, UserId = userId }, type, true);
        }
        var name = title?.Trim() ?? "";
        if (name.Length == 0) throw new InvalidOperationException("Hangi belge olduğunu seç.");
        if (name.Length is < 2 or > 80) throw new InvalidOperationException("Belgenin adı 2 ile 80 karakter arasında olmalı.");
        if (DocumentRules.IsSensitive(name)) throw new InvalidOperationException(DocumentRules.SensitiveMessage);
        var others = await mine.Where(d => d.TypeId == null).ToListAsync(ct);
        return others.FirstOrDefault(d => Turkish.Compare(d.Title, name, System.Globalization.CompareOptions.IgnoreCase) == 0) is { } same
            ? (same, null, false) : (new StaffDocument { Title = name, UserId = userId }, null, true);
    }
}
