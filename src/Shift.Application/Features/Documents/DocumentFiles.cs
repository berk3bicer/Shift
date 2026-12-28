using System.Security.Cryptography;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Documents;

public record DocumentFileDto(Guid Id, string Name, string ContentType, long Size, DateTime UploadedAt, string? UploadedByName,
    DocumentFileStatus Status, DateOnly? ProposedExpiresOn, string? RejectNote, Guid DocumentId);

public record DocumentDetailDto(Guid? Id, Guid? TypeId, string Name, DocumentState State, DateOnly? ExpiresOn,
    bool OnPaper, bool Pending, int FileCount, bool HasExpiry,
    IReadOnlyList<DocumentFileDto> Files, IReadOnlyList<DocumentFileDto> Previous)
    : DocumentStateDto(Id, TypeId, Name, State, ExpiresOn, OnPaper, Pending, FileCount, HasExpiry);

public record PersonDocumentsQuery(Guid UserId) : IRequest<PersonDocumentsDto>;
public record PersonDocumentsDto(Guid UserId, bool CanEdit, IReadOnlyList<DocumentDetailDto> Documents);

// Yetkilinin yüklediği dosya kabul edilmiş sayılır. NewVersion: eskiler "Önceki dosyalar"a geçer.
public record UploadDocumentFileCommand(Guid UserId, byte[] Content, string? FileName, Guid? TypeId = null, Guid? DocumentId = null,
    string? Title = null, DateOnly? ExpiresOn = null, bool NewVersion = false) : IRequest<DocumentFileDto>;
// Personelin gönderdiği dosya yetkili bakana kadar bekler.
public record UploadMyDocumentFileCommand(byte[] Content, string? FileName, Guid? TypeId = null, Guid? DocumentId = null,
    DateOnly? ExpiresOn = null) : IRequest<DocumentFileDto>;
// FileIds: yetkilinin ekranda gördüğü bekleyenler; o sırada gelen yeni dosya görülmeden karara bağlanmaz.
public record DecideDocumentFileCommand(Guid Id, bool Accept, DateOnly? ExpiresOn = null, string? Note = null, IReadOnlyList<Guid>? FileIds = null) : IRequest;
public record DeleteDocumentFileCommand(Guid Id) : IRequest;
public record DocumentFileQuery(Guid Id) : IRequest<DocumentFileContent>;
public record DocumentFileContent(byte[] Content, string ContentType, string Name);
public record SetDocumentExpiryCommand(Guid DocumentId, DateOnly? ExpiresOn) : IRequest;
public record DeleteDocumentCommand(Guid DocumentId) : IRequest;   // yalnız "başka belge"

public class UploadDocumentFileValidator : AbstractValidator<UploadDocumentFileCommand>
{
    public UploadDocumentFileValidator()
    {
        RuleFor(x => x.Content).FileContent();
        RuleFor(x => x.ExpiresOn).SaneDate();
    }
}

public class UploadMyDocumentFileValidator : AbstractValidator<UploadMyDocumentFileCommand>
{
    public UploadMyDocumentFileValidator()
    {
        RuleFor(x => x.Content).FileContent();
        RuleFor(x => x.ExpiresOn).SaneDate();
    }
}

public class DecideDocumentFileValidator : AbstractValidator<DecideDocumentFileCommand>
{
    public DecideDocumentFileValidator()
    {
        RuleFor(x => x.Note).Must(n => !string.IsNullOrWhiteSpace(n)).When(x => !x.Accept).WithMessage("Neden geri çevirdiğini yaz.");
        RuleFor(x => x.Note).Must(n => n is null || n.Trim().Length <= 200).WithMessage("Gerekçe en çok 200 karakter olabilir.");
        RuleFor(x => x.ExpiresOn).SaneDate();
    }
}

public class SetDocumentExpiryValidator : AbstractValidator<SetDocumentExpiryCommand>
{
    public SetDocumentExpiryValidator() => RuleFor(x => x.ExpiresOn).SaneDate();
}

internal static class DocumentFileValidation
{
    public static void FileContent<T>(this IRuleBuilderInitial<T, byte[]> rule)
        => rule.Cascade(CascadeMode.Stop)
            .Must(c => c is { Length: > 0 }).WithMessage("Dosya boş.")
            .Must(c => c.Length <= DocumentContent.MaxBytes).WithMessage(DocumentContent.SizeMessage)
            .Must(c => DocumentContent.Sniff(c) is not null).WithMessage(DocumentContent.TypeMessage);

    public static void SaneDate<T>(this IRuleBuilderInitial<T, DateOnly?> rule)
        => rule.Must(d => d is null || d.Value.Year is >= 2000 and <= 2100).WithMessage("Son tarih geçerli değil.");
}

public class DocumentFileHandlers :
    IRequestHandler<MyDocumentsQuery, IReadOnlyList<DocumentDetailDto>>, IRequestHandler<PersonDocumentsQuery, PersonDocumentsDto>,
    IRequestHandler<UploadDocumentFileCommand, DocumentFileDto>, IRequestHandler<UploadMyDocumentFileCommand, DocumentFileDto>,
    IRequestHandler<DecideDocumentFileCommand>, IRequestHandler<DeleteDocumentFileCommand>,
    IRequestHandler<DocumentFileQuery, DocumentFileContent>,
    IRequestHandler<SetDocumentExpiryCommand>, IRequestHandler<DeleteDocumentCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IDocumentStore _store;
    private readonly DocumentTrash _trash;

    public DocumentFileHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, IDocumentStore store, DocumentTrash trash)
    {
        _db = db;
        _currentUser = currentUser;
        _store = store;
        _trash = trash;
    }

    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());
    private Guid Me => _currentUser.GetUserId()!.Value;

    // ── Okuma ──

    // Kişi kendi belgelerinin güncel dosyalarını görür; önceki sürümler yalnız yetkiliye.
    public async Task<IReadOnlyList<DocumentDetailDto>> Handle(MyDocumentsQuery r, CancellationToken ct)
        => await DetailsAsync(Me, previous: false, ct);

    public async Task<PersonDocumentsDto> Handle(PersonDocumentsQuery r, CancellationToken ct)
    {
        var user = await _db.Users.Where(u => u.Id == r.UserId).Select(u => new { u.ErasedAt }).FirstOrDefaultAsync(ct)
            ?? throw new KeyNotFoundException("Kişi bulunamadı.");
        return new PersonDocumentsDto(r.UserId, user.ErasedAt == null, await DetailsAsync(r.UserId, previous: true, ct));
    }

    private async Task<List<DocumentDetailDto>> DetailsAsync(Guid userId, bool previous, CancellationToken ct)
    {
        var position = await _db.Users.Where(u => u.Id == userId).Select(u => u.PositionId).FirstOrDefaultAsync(ct);
        var types = await DocumentReader.TypesAsync(_db, ct);
        var rows = await DocumentReader.RowsAsync(_db, [userId], ct);
        var files = (await _db.DocumentFiles.Where(f => f.UserId == userId && (previous || f.ReplacedAt == null))
                .OrderBy(f => f.CreatedAt)
                .Select(f => new
                {
                    f.ReplacedAt,
                    Dto = new DocumentFileDto(f.Id, f.FileName, f.ContentType, f.Size, f.CreatedAt,
                        f.UploadedByUser != null ? f.UploadedByUser.FullName : null, f.Status, f.ProposedExpiresOn, f.RejectNote, f.StaffDocumentId)
                }).ToListAsync(ct))
            .ToLookup(f => f.Dto.DocumentId);
        return DocumentReader.States(types, position, rows, Today).Select(s =>
        {
            var own = s.Id is { } id ? files[id].ToList() : [];
            return new DocumentDetailDto(s.Id, s.TypeId, s.Name, s.State, s.ExpiresOn, s.OnPaper, s.Pending, s.FileCount, s.HasExpiry,
                own.Where(f => f.ReplacedAt == null).Select(f => f.Dto).ToList(),
                own.Where(f => f.ReplacedAt != null).Select(f => f.Dto).ToList());
        }).ToList();
    }

    public async Task<DocumentFileContent> Handle(DocumentFileQuery r, CancellationToken ct)
    {
        var file = await _db.DocumentFiles.FirstOrDefaultAsync(f => f.Id == r.Id, ct) ?? throw new KeyNotFoundException("Dosya bulunamadı.");
        try
        {
            return new DocumentFileContent(await _store.ReadAsync(file.TenantId, file.StorageKey, ct), file.ContentType, file.FileName);
        }
        catch (InvalidDataException)
        {
            throw new InvalidOperationException("Dosya şu an açılamıyor. Silme, bize yaz.");
        }
    }

    // ── Yükleme ──

    public async Task<DocumentFileDto> Handle(UploadDocumentFileCommand r, CancellationToken ct)
    {
        var (doc, type, isNew) = await DocumentLookup.FindAsync(_db, r.UserId, r.DocumentId, r.TypeId, r.Title, ct);
        var hash = Convert.ToHexString(SHA256.HashData(r.Content));
        var current = doc.Files.Where(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null).ToList();
        // Kopan bağlantıdan sonra aynı dosya yeniden gelirse ikinci kez eklenmez.
        if (current.FirstOrDefault(f => f.ContentHash == hash) is { } same && (!r.NewVersion || current.Count == 1))
            return await DtoAsync(same, ct);
        if (!r.NewVersion && current.Count >= DocumentContent.MaxFilesPerDocument)
            throw new InvalidOperationException($"Bir belgede en çok {DocumentContent.MaxFilesPerDocument} dosya olabilir. Yeni sürüm olarak yükle.");
        var present = doc.OnPaper || current.Count > 0;
        var file = await AddFileAsync(doc, isNew, r.Content, r.FileName, hash, ct);

        if (r.NewVersion)
            foreach (var old in current) old.ReplacedAt = DateTime.UtcNow;
        if (type is { HasExpiry: false }) doc.ExpiresOn = null;
        else if (r.NewVersion || !present) doc.ExpiresOn = r.ExpiresOn;
        else if (r.ExpiresOn != null) doc.ExpiresOn = r.ExpiresOn;
        (doc.ReceivedAt, doc.ReceivedByUserId, doc.UpdatedAt) = (DateTime.UtcNow, Me, DateTime.UtcNow);
        await _db.SaveChangesAsync(ct);
        return await DtoAsync(file, ct);
    }

    public async Task<DocumentFileDto> Handle(UploadMyDocumentFileCommand r, CancellationToken ct)
    {
        var me = Me;
        if (r.DocumentId is null && r.TypeId is null) throw new InvalidOperationException("Hangi belge olduğunu seç.");
        var (doc, type, isNew) = await DocumentLookup.FindAsync(_db, me, r.DocumentId, r.TypeId, null, ct);
        // Yalnız kendisinden istenen belgeye: pozisyonuna istenmeyen türde kaydı yoksa gönderemez.
        if (isNew && type!.PositionId is { } position && !await _db.Users.AnyAsync(u => u.Id == me && u.PositionId == position, ct))
            throw new InvalidOperationException("Bu belge senden istenmiyor.");

        var hash = Convert.ToHexString(SHA256.HashData(r.Content));
        if (doc.Files.FirstOrDefault(f => f.ContentHash == hash && f.ReplacedAt == null && f.Status != DocumentFileStatus.Rejected) is { } same)
            return await DtoAsync(same, ct);
        var waiting = doc.Files.Count(f => f.Status == DocumentFileStatus.Pending);
        if (waiting >= DocumentContent.MaxFilesPerDocument)
            throw new InvalidOperationException($"Bu belgede bekleyen {waiting} dosyan var. Yetkilinin bakmasını bekle.");
        if (await _db.DocumentFiles.CountAsync(f => f.UserId == me && f.Status == DocumentFileStatus.Pending, ct) >= DocumentContent.MaxPendingPerPerson)
            throw new InvalidOperationException($"Bekleyen {DocumentContent.MaxPendingPerPerson} dosyan var. Yetkilinin bakmasını bekle.");

        var file = await AddFileAsync(doc, isNew, r.Content, r.FileName, hash, ct);
        file.Status = DocumentFileStatus.Pending;
        file.ProposedExpiresOn = type is { HasExpiry: false } ? null : r.ExpiresOn;
        // Yenisi gelince geri çevrilen eski gönderimin tutulacak bir yanı kalmaz.
        Remove(doc.Files.Where(f => f.Status == DocumentFileStatus.Rejected).ToList());
        doc.UpdatedAt = DateTime.UtcNow;

        // Aynı belge için üst üste gönderimde tek bildirim.
        if (waiting == 0)
        {
            var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            var branches = await _db.UserBranches.Where(b => b.UserId == me).Select(b => b.BranchId).ToListAsync(ct);
            await Notifier.AddToApproversAsync(_db, branches, [me], Permission.Documents, NotificationType.DocumentSubmitted,
                $"{name}: {type?.Name ?? doc.Title} gönderdi. Bakman gerekiyor.", me, ct);
        }
        await _db.SaveChangesAsync(ct);
        return await DtoAsync(file, ct);
    }

    private async Task<DocumentFile> AddFileAsync(StaffDocument doc, bool isNew, byte[] content, string? fileName, string hash, CancellationToken ct)
    {
        var used = await _db.DocumentFiles.SumAsync(f => (long?)f.Size, ct) ?? 0;
        if (used + content.Length > DocumentContent.TenantQuotaBytes)
            throw new InvalidOperationException("İşletmenin belge alanı doldu (1 GB). Eski dosyaları silince yeniden yükleyebilirsin.");
        var (extension, contentType) = DocumentContent.Sniff(content)!.Value;
        var tenantId = await _db.Users.Where(u => u.Id == doc.UserId).Select(u => u.TenantId).FirstAsync(ct);
        var key = await _store.SaveAsync(tenantId, content, ct);
        _trash.Written.Add(key);
        if (isNew) _db.StaffDocuments.Add(doc);
        var file = new DocumentFile
        {
            StaffDocumentId = doc.Id, UserId = doc.UserId, StorageKey = key, FileName = DocumentContent.CleanName(fileName, extension),
            ContentType = contentType, Size = content.Length, ContentHash = hash, UploadedByUserId = Me, Status = DocumentFileStatus.Accepted
        };
        _db.DocumentFiles.Add(file);
        return file;
    }

    private async Task<DocumentFileDto> DtoAsync(DocumentFile f, CancellationToken ct)
    {
        var by = await _db.Users.Where(u => u.Id == f.UploadedByUserId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
        return new DocumentFileDto(f.Id, f.FileName, f.ContentType, f.Size, f.CreatedAt, by, f.Status, f.ProposedExpiresOn, f.RejectNote, f.StaffDocumentId);
    }

    // ── Karar ve silme ──

    // Aynı belgenin görülen bekleyenleri birlikte karara bağlanır.
    public async Task Handle(DecideDocumentFileCommand r, CancellationToken ct)
    {
        var (file, doc) = await FileAsync(r.Id, ct);
        if (file.Status != DocumentFileStatus.Pending) throw new InvalidOperationException("Bu dosya zaten karara bağlanmış.");
        var waiting = doc.Files.Where(f => f.Status == DocumentFileStatus.Pending && (f.Id == r.Id || r.FileIds is null || r.FileIds.Contains(f.Id))).ToList();
        var name = doc.Type?.Name ?? doc.Title;
        var now = DateTime.UtcNow;
        var note = r.Note?.Trim();
        if (r.Accept)
        {
            // Geçerli dosya varsa bu yeni sürümdür; bu gönderimden sonra kabul edilmişse aynı belgenin öteki sayfasıdır.
            var sentAt = waiting.Min(f => f.CreatedAt);
            foreach (var old in doc.Files.Where(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null && (f.UpdatedAt ?? f.CreatedAt) < sentAt))
                old.ReplacedAt = now;
            Remove(doc.Files.Where(f => f.Status == DocumentFileStatus.Rejected).ToList());
            foreach (var f in waiting) (f.Status, f.UpdatedAt) = (DocumentFileStatus.Accepted, now);
            doc.ExpiresOn = doc.Type is { HasExpiry: false } ? null : r.ExpiresOn;
            (doc.ReceivedAt, doc.ReceivedByUserId) = (now, Me);
        }
        else
            foreach (var f in waiting) (f.Status, f.RejectNote, f.UpdatedAt) = (DocumentFileStatus.Rejected, note, now);
        doc.UpdatedAt = now;

        if (await _db.Users.AnyAsync(u => u.Id == doc.UserId && u.IsActive, ct))
            Notifier.Add(_db, doc.UserId, r.Accept ? NotificationType.DocumentAccepted : NotificationType.DocumentRejected,
                r.Accept ? $"{name} kabul edildi." : $"{name} geri çevrildi: {note!.TrimEnd('.')}. Yenisini gönder.", doc.Id);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteDocumentFileCommand r, CancellationToken ct)
    {
        var (file, doc) = await FileAsync(r.Id, ct);
        var rest = doc.Files.Where(f => f.Id != file.Id).ToList();
        Remove([file]);
        if (!doc.OnPaper && !rest.Any(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null))
        {
            (doc.ExpiresOn, doc.ReceivedAt, doc.ReceivedByUserId) = (null, null, null);
            if (doc.TypeId != null && rest.Count == 0) _db.StaffDocuments.Remove(doc);
        }
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(SetDocumentExpiryCommand r, CancellationToken ct)
    {
        var doc = await DocumentAsync(r.DocumentId, ct);
        if (doc.Type is { HasExpiry: false }) throw new InvalidOperationException("Bu belgede son tarih tutulmuyor.");
        if (!doc.OnPaper && !doc.Files.Any(f => f.Status == DocumentFileStatus.Accepted && f.ReplacedAt == null))
            throw new InvalidOperationException("Önce belge alınmalı.");
        (doc.ExpiresOn, doc.UpdatedAt) = (r.ExpiresOn, DateTime.UtcNow);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteDocumentCommand r, CancellationToken ct)
    {
        var doc = await DocumentAsync(r.DocumentId, ct);
        if (doc.TypeId != null) throw new InvalidOperationException("İstenen belge silinmez. Dosyasını silebilir ya da eksik sayabilirsin.");
        Remove(doc.Files.ToList());
        _db.StaffDocuments.Remove(doc);
        await _db.SaveChangesAsync(ct);
    }

    private async Task<StaffDocument> DocumentAsync(Guid id, CancellationToken ct)
        => await _db.StaffDocuments.Include(d => d.Files).Include(d => d.Type).FirstOrDefaultAsync(d => d.Id == id, ct)
           ?? throw new KeyNotFoundException("Belge bulunamadı.");

    private async Task<(DocumentFile File, StaffDocument Doc)> FileAsync(Guid id, CancellationToken ct)
    {
        var documentId = await _db.DocumentFiles.Where(f => f.Id == id).Select(f => (Guid?)f.StaffDocumentId).FirstOrDefaultAsync(ct)
            ?? throw new KeyNotFoundException("Dosya bulunamadı.");
        var doc = await DocumentAsync(documentId, ct);
        return (doc.Files.First(f => f.Id == id), doc);
    }

    private void Remove(IReadOnlyList<DocumentFile> files)
    {
        _trash.Obsolete.AddRange(files.Select(f => f.StorageKey));
        _db.DocumentFiles.RemoveRange(files);
    }
}
