using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Training;

// Id null = yeni kart.
public record SaveTrainingCardCommand(
    Guid? Id, Guid? BranchId, Guid? PositionId, string Title, IReadOnlyList<string> Steps,
    string? VideoUrl, int? Day, bool NeededOnShift) : IRequest<Guid>;
public record DeleteTrainingCardCommand(Guid Id) : IRequest;
public record DeleteTrainingPhotoCommand(Guid AttachmentId) : IRequest;

public record TrainingPhotoDto(Guid Id, string Url);
public record TrainingCardDto(
    Guid Id, Guid? BranchId, Guid? PositionId, string? PositionName, string Title, IReadOnlyList<string> Steps,
    string? VideoUrl, int? Day, bool NeededOnShift, IReadOnlyList<TrainingPhotoDto> Photos);

public class SaveTrainingCardValidator : AbstractValidator<SaveTrainingCardCommand>
{
    public SaveTrainingCardValidator()
    {
        RuleFor(x => x.Title).Must(t => t?.Trim().Length is >= 2 and <= 80).WithMessage("Kartın adı 2 ile 80 karakter arasında olmalı.");
        RuleFor(x => x.Steps).Must(s => TrainingRules.Clean(s).Count is >= 1 and <= 12).WithMessage("En az 1, en çok 12 adım yaz.");
        RuleFor(x => x.Steps).Must(s => TrainingRules.Clean(s).All(l => l.Length <= 200)).WithMessage("Bir adım en çok 200 karakter olabilir.");
        RuleFor(x => x.Day).Must(d => d is null or (>= 1 and <= TrainingRules.PlanDays)).WithMessage("Gün 1 ile 14 arasında olmalı.");
        RuleFor(x => x.VideoUrl).Must(u => string.IsNullOrWhiteSpace(u)
                || (u.Trim().Length <= 500 && Uri.TryCreate(u.Trim(), UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps))
            .WithMessage("Video bağlantısı https:// ile başlamalı.");
    }
}

public static class TrainingRules
{
    public const int PlanDays = 14;
    public const int MaxPhotos = 4;

    // Adımlar tek metinde satır satır durur; adımın içindeki satır sonu boşluğa döner.
    public static List<string> Clean(IReadOnlyList<string>? steps)
        => (steps ?? []).Select(s => string.Join(' ', (s ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)))
            .Where(s => s.Length > 0).ToList();

    public static IQueryable<TrainingCard> For(this IQueryable<TrainingCard> cards, List<Guid> branches)
        => cards.Where(c => c.IsActive && (c.BranchId == null || branches.Contains(c.BranchId.Value)));

    public static async Task<List<TrainingCardDto>> ToDtosAsync(
        IShiftDbContext db, IFileStorage storage, IQueryable<TrainingCard> query, CancellationToken ct)
    {
        var cards = await query.Select(c => new { Card = c, Position = c.Position != null ? c.Position.Name : null }).ToListAsync(ct);
        var ids = cards.Select(c => c.Card.Id).ToList();
        var photos = await db.Attachments
            .Where(a => a.OwnerType == AttachmentOwnerType.TrainingCard && ids.Contains(a.OwnerId))
            .OrderBy(a => a.CreatedAt).Select(a => new { a.Id, a.OwnerId, a.StorageKey }).ToListAsync(ct);
        var urls = new Dictionary<Guid, List<TrainingPhotoDto>>();
        foreach (var p in photos)
        {
            if (!urls.TryGetValue(p.OwnerId, out var list)) urls[p.OwnerId] = list = [];
            list.Add(new TrainingPhotoDto(p.Id, await storage.CreateDownloadUrlAsync(p.StorageKey, ct)));
        }
        return cards.OrderBy(c => c.Card.Day ?? int.MaxValue).ThenBy(c => c.Card.Title, StringComparer.Create(new("tr-TR"), true))
            .Select(c => new TrainingCardDto(c.Card.Id, c.Card.BranchId, c.Card.PositionId, c.Position, c.Card.Title,
                c.Card.Steps.Split('\n'), c.Card.VideoUrl, c.Card.Day, c.Card.NeededOnShift,
                urls.GetValueOrDefault(c.Card.Id) ?? [])).ToList();
    }
}

public class TrainingCardHandlers :
    IRequestHandler<SaveTrainingCardCommand, Guid>, IRequestHandler<DeleteTrainingCardCommand>, IRequestHandler<DeleteTrainingPhotoCommand>
{
    private readonly IShiftDbContext _db;
    private readonly IFileStorage _storage;

    public TrainingCardHandlers(IShiftDbContext db, IFileStorage storage)
    {
        _db = db;
        _storage = storage;
    }

    public async Task<Guid> Handle(SaveTrainingCardCommand r, CancellationToken ct)
    {
        if (r.BranchId is { } b && !await _db.Branches.AnyAsync(x => x.Id == b, ct)) throw new InvalidOperationException("Şube bulunamadı.");
        if (r.PositionId is { } p && !await _db.Positions.AnyAsync(x => x.Id == p, ct)) throw new InvalidOperationException("Pozisyon bulunamadı.");

        TrainingCard card;
        if (r.Id is { } id)
        {
            card = await _db.TrainingCards.FirstOrDefaultAsync(c => c.Id == id && c.IsActive, ct)
                ?? throw new InvalidOperationException("Kart bulunamadı.");
            card.UpdatedAt = DateTime.UtcNow;
        }
        else _db.TrainingCards.Add(card = new TrainingCard());

        (card.BranchId, card.PositionId, card.Title, card.Steps) = (r.BranchId, r.PositionId, r.Title.Trim(), string.Join('\n', TrainingRules.Clean(r.Steps)));
        (card.VideoUrl, card.Day, card.NeededOnShift) = (string.IsNullOrWhiteSpace(r.VideoUrl) ? null : r.VideoUrl.Trim(), r.Day, r.NeededOnShift);
        await _db.SaveChangesAsync(ct);
        return card.Id;
    }

    public async Task Handle(DeleteTrainingCardCommand r, CancellationToken ct)
    {
        if (await _db.TrainingCards.FirstOrDefaultAsync(c => c.Id == r.Id && c.IsActive, ct) is not { } card) return;
        card.IsActive = false;
        card.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteTrainingPhotoCommand r, CancellationToken ct)
    {
        var photo = await _db.Attachments.FirstOrDefaultAsync(a => a.Id == r.AttachmentId && a.OwnerType == AttachmentOwnerType.TrainingCard, ct);
        if (photo is null) return;
        _db.Attachments.Remove(photo);
        await _db.SaveChangesAsync(ct);
        await _storage.DeleteAsync(photo.StorageKey, ct);
    }
}
