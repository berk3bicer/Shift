using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Documents;

public record DocumentTypeDto(Guid Id, string Name, Guid? PositionId, string? PositionName, bool HasExpiry, bool WarnOnSchedule);

public record DocumentBoardQuery(Guid BranchId) : IRequest<DocumentBoardDto>;
public record DocumentBoardDto(IReadOnlyList<DocumentTypeDto> Types, IReadOnlyList<DocumentPersonDto> People);
// Documents: kişiden beklenen her belge için bir satır.
public record DocumentPersonDto(Guid UserId, string Name, string? PositionName, IReadOnlyList<DocumentStateDto> Documents);
public record DocumentStateDto(Guid TypeId, string Name, DocumentState State, DateOnly? ExpiresOn);
public enum DocumentState { Missing = 0, Ok = 1, Expiring = 2, Expired = 3 }

public record MyDocumentsQuery : IRequest<IReadOnlyList<DocumentStateDto>>;

public record SaveDocumentTypeCommand(Guid? Id, string Name, Guid? PositionId, bool HasExpiry, bool WarnOnSchedule) : IRequest<Guid>;
public record DeleteDocumentTypeCommand(Guid Id) : IRequest;
public record MarkDocumentCommand(Guid UserId, Guid TypeId, bool Received, DateOnly? ExpiresOn) : IRequest;

// Çizelge: o hafta vardiyası olup "çizelgede uyar" denen belgesi eksik ya da süresi dolmuş kişiler.
public record ScheduleDocumentsQuery(Guid BranchId, DateTime From, DateTime To) : IRequest<IReadOnlyList<ScheduleDocumentDto>>;
public record ScheduleDocumentDto(Guid TypeId, string Name, IReadOnlyList<string> People);

public class SaveDocumentTypeValidator : AbstractValidator<SaveDocumentTypeCommand>
{
    public SaveDocumentTypeValidator()
    {
        RuleFor(x => x.Name).Must(n => n?.Trim().Length is >= 2 and <= 80).WithMessage("Belgenin adı 2 ile 80 karakter arasında olmalı.");
        RuleFor(x => x.Name).Must(n => !DocumentRules.IsSensitive(n))
            .WithMessage("Sağlık ve sabıka bilgisi özel nitelikli kişisel veridir, burada takip edilmez.");
    }
}

public static class DocumentRules
{
    public const int SoonDays = 30;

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

public class DocumentHandlers :
    IRequestHandler<DocumentBoardQuery, DocumentBoardDto>, IRequestHandler<MyDocumentsQuery, IReadOnlyList<DocumentStateDto>>,
    IRequestHandler<SaveDocumentTypeCommand, Guid>, IRequestHandler<DeleteDocumentTypeCommand>, IRequestHandler<MarkDocumentCommand>,
    IRequestHandler<ScheduleDocumentsQuery, IReadOnlyList<ScheduleDocumentDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public DocumentHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());

    private Task<List<DocumentTypeDto>> TypesAsync(CancellationToken ct)
        => _db.DocumentTypes.Where(t => t.IsActive).OrderBy(t => t.CreatedAt)
            .Select(t => new DocumentTypeDto(t.Id, t.Name, t.PositionId, t.Position != null ? t.Position.Name : null, t.HasExpiry, t.WarnOnSchedule))
            .ToListAsync(ct);

    // Kişinin pozisyonundan beklenen belgeler; pozisyonu değişse de verdiği belge listede kalır.
    private static List<DocumentStateDto> States(List<DocumentTypeDto> types, Guid? positionId, Dictionary<Guid, DateOnly?> have, DateOnly today)
        => types.Where(t => t.PositionId is null || t.PositionId == positionId || have.ContainsKey(t.Id))
            .Select(t => have.TryGetValue(t.Id, out var until)
                ? new DocumentStateDto(t.Id, t.Name, DocumentRules.StateOf(until, today), until)
                : new DocumentStateDto(t.Id, t.Name, DocumentState.Missing, null)).ToList();

    public async Task<DocumentBoardDto> Handle(DocumentBoardQuery r, CancellationToken ct)
    {
        var types = await TypesAsync(ct);
        var people = await _db.Users
            .Where(u => u.IsActive && _db.UserBranches.Any(b => b.UserId == u.Id && b.BranchId == r.BranchId)
                     && !_db.UserRoles.Any(x => x.UserId == u.Id && (x.Role.Type == RoleType.Owner || x.Role.Type == RoleType.Supplier)))
            .OrderBy(u => u.FullName)
            .Select(u => new { u.Id, u.FullName, u.PositionId, Position = u.Position != null ? u.Position.Name : null }).ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();
        var docs = (await _db.StaffDocuments.Where(d => ids.Contains(d.UserId)).Select(d => new { d.UserId, d.TypeId, d.ExpiresOn }).ToListAsync(ct))
            .ToLookup(d => d.UserId);
        return new DocumentBoardDto(types, people.Select(p => new DocumentPersonDto(p.Id, p.FullName, p.Position,
            States(types, p.PositionId, docs[p.Id].ToDictionary(d => d.TypeId, d => d.ExpiresOn), Today))).ToList());
    }

    public async Task<IReadOnlyList<DocumentStateDto>> Handle(MyDocumentsQuery r, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        var position = await _db.Users.Where(u => u.Id == me).Select(u => u.PositionId).FirstOrDefaultAsync(ct);
        var have = await _db.StaffDocuments.Where(d => d.UserId == me).ToDictionaryAsync(d => d.TypeId, d => d.ExpiresOn, ct);
        return States(await TypesAsync(ct), position, have, Today);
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
                foreach (var d in await _db.StaffDocuments.Where(d => d.TypeId == id && d.ExpiresOn != null).ToListAsync(ct)) d.ExpiresOn = null;
        }
        else _db.DocumentTypes.Add(type = new DocumentType());
        (type.Name, type.PositionId, type.HasExpiry, type.WarnOnSchedule) = (name, r.PositionId, r.HasExpiry, r.WarnOnSchedule);
        await _db.SaveChangesAsync(ct);
        return type.Id;
    }

    // Belge artık istenmiyorsa kişisel kaydı da tutmanın gerekçesi kalmaz: işaretler birlikte silinir.
    public async Task Handle(DeleteDocumentTypeCommand r, CancellationToken ct)
    {
        if (await _db.DocumentTypes.FirstOrDefaultAsync(t => t.Id == r.Id, ct) is not { } type) return;
        _db.StaffDocuments.RemoveRange(await _db.StaffDocuments.Where(d => d.TypeId == type.Id).ToListAsync(ct));
        _db.DocumentTypes.Remove(type);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(MarkDocumentCommand r, CancellationToken ct)
    {
        var type = await _db.DocumentTypes.FirstOrDefaultAsync(t => t.Id == r.TypeId && t.IsActive, ct) ?? throw new InvalidOperationException("Belge bulunamadı.");
        if (!await _db.Users.AnyAsync(u => u.Id == r.UserId, ct)) throw new InvalidOperationException("Kişi bulunamadı.");
        var doc = await _db.StaffDocuments.FirstOrDefaultAsync(d => d.TypeId == r.TypeId && d.UserId == r.UserId, ct);
        if (!r.Received)
        {
            if (doc is null) return;
            _db.StaffDocuments.Remove(doc);
        }
        else
        {
            if (doc is null) _db.StaffDocuments.Add(doc = new StaffDocument { TypeId = r.TypeId, UserId = r.UserId });
            else doc.UpdatedAt = DateTime.UtcNow;
            doc.ExpiresOn = type.HasExpiry ? r.ExpiresOn : null;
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
        var docs = await _db.StaffDocuments.Where(d => ids.Contains(d.TypeId)).Select(d => new { d.TypeId, d.UserId, d.ExpiresOn }).ToListAsync(ct);
        // Hiç işaretlenmemiş belge türü henüz kullanılmıyor demektir: bütün ekibi "eksik" diye yazma.
        return types.Where(t => docs.Any(d => d.TypeId == t.Id)).Select(t => new ScheduleDocumentDto(t.Id, t.Name, planned
                .Where(p => (t.PositionId is null || t.PositionId == p.PositionId)
                    && !docs.Any(d => d.TypeId == t.Id && d.UserId == p.Id && (d.ExpiresOn is not { } until || until >= DateOnly.FromDateTime(p.StartTime))))
                .Select(p => p.FullName).Distinct().Order().ToList()))
            .Where(t => t.People.Count > 0).ToList();
    }
}
