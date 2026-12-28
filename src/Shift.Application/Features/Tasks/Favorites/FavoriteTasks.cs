using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Roles;
using Shift.Application.Features.Tasks.Create;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.Favorites;

// Favori görevler: işletmenin ortak kalıp listesi. Görevlerden bağımsız kopyadır.
public record ListFavoriteTasksQuery : IRequest<IReadOnlyList<FavoriteTaskDto>>;

public record FavoriteTaskDto(Guid Id, string Title, string? Description, int Priority, int Category, bool RequiresPhoto,
    Guid? AssignedPositionId, string? AssignedPositionName);

// Id boşsa yeni favori.
public record SaveFavoriteTaskCommand(Guid? Id, string Title, string? Description, TaskPriority Priority, TaskCategory Category,
    bool RequiresPhoto, Guid? AssignedPositionId) : IRequest<Guid>;

public record DeleteFavoriteTaskCommand(Guid Id) : IRequest;

// Seçilen favorilerden görev açar. Kişi verilirse favorinin pozisyonunun yerine geçer.
public record CreateTasksFromFavoritesCommand(Guid BranchId, IReadOnlyList<Guid> FavoriteIds, DateTime? DueDate = null,
    Guid? AssignedUserId = null) : IRequest<CreateTasksFromFavoritesResult>;

public record CreateTasksFromFavoritesResult(IReadOnlyList<Guid> TaskIds);

public class SaveFavoriteTaskValidator : AbstractValidator<SaveFavoriteTaskCommand>
{
    public SaveFavoriteTaskValidator()
    {
        RuleFor(x => x.Title).NotEmpty().WithMessage("Görev başlığı zorunlu.").MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(2000);
        RuleFor(x => x.Priority).IsInEnum();
        RuleFor(x => x.Category).IsInEnum();
    }
}

public class CreateTasksFromFavoritesValidator : AbstractValidator<CreateTasksFromFavoritesCommand>
{
    public CreateTasksFromFavoritesValidator() =>
        RuleFor(x => x.FavoriteIds).NotEmpty().WithMessage("Eklenecek görevi seç.")
            .Must(i => i is null || i.Count <= FavoriteTaskHandlers.Max).WithMessage($"Tek seferde en çok {FavoriteTaskHandlers.Max} görev eklenebilir.");
}

public class FavoriteTaskHandlers : IRequestHandler<ListFavoriteTasksQuery, IReadOnlyList<FavoriteTaskDto>>,
    IRequestHandler<SaveFavoriteTaskCommand, Guid>, IRequestHandler<DeleteFavoriteTaskCommand>,
    IRequestHandler<CreateTasksFromFavoritesCommand, CreateTasksFromFavoritesResult>
{
    public const int Max = 50;

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public FavoriteTaskHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<FavoriteTaskDto>> Handle(ListFavoriteTasksQuery request, CancellationToken ct)
        => await _db.FavoriteTasks.OrderBy(f => f.SortOrder).ThenBy(f => f.CreatedAt)
            .Select(f => new FavoriteTaskDto(f.Id, f.Title, f.Description, (int)f.Priority, (int)f.Category, f.RequiresPhoto,
                f.AssignedPositionId, f.AssignedPosition != null ? f.AssignedPosition.Name : null))
            .ToListAsync(ct);

    public async Task<Guid> Handle(SaveFavoriteTaskCommand request, CancellationToken ct)
    {
        var title = request.Title.Trim();
        var all = await _db.FavoriteTasks.ToListAsync(ct);
        if (all.Any(f => f.Id != request.Id && RoleHandlers.Same(f.Title, title)))
            throw new InvalidOperationException("Bu başlık favorilerde zaten var.");
        if (request.AssignedPositionId is { } position && !await _db.Positions.AnyAsync(p => p.Id == position, ct))
            throw new InvalidOperationException("Atanacak pozisyon bulunamadı.");

        FavoriteTask favorite;
        if (request.Id is { } id)
        {
            favorite = all.FirstOrDefault(f => f.Id == id) ?? throw new KeyNotFoundException("Favori bulunamadı.");
            favorite.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            if (all.Count >= Max) throw new InvalidOperationException($"En fazla {Max} favori görev olabilir.");
            favorite = new FavoriteTask { SortOrder = all.Count == 0 ? 0 : all.Max(f => f.SortOrder) + 1 };
            _db.FavoriteTasks.Add(favorite);
        }
        favorite.Title = title;
        favorite.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        favorite.Priority = request.Priority;
        favorite.Category = request.Category;
        favorite.RequiresPhoto = request.RequiresPhoto;
        favorite.AssignedPositionId = request.AssignedPositionId;
        await _db.SaveChangesAsync(ct);
        return favorite.Id;
    }

    public async Task Handle(DeleteFavoriteTaskCommand request, CancellationToken ct)
    {
        _db.FavoriteTasks.Remove(await _db.FavoriteTasks.FirstOrDefaultAsync(f => f.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Favori bulunamadı."));
        await _db.SaveChangesAsync(ct);
    }

    // Hepsi tek işlemde: biri bulunamazsa hiçbiri açılmaz.
    public async Task<CreateTasksFromFavoritesResult> Handle(CreateTasksFromFavoritesCommand request, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == request.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        if (request.AssignedUserId is { } userId && !await _db.Users.AnyAsync(u => u.Id == userId, ct))
            throw new InvalidOperationException("Atanacak personel bulunamadı.");

        var ids = request.FavoriteIds.Distinct().ToList();
        var favorites = await _db.FavoriteTasks.Where(f => ids.Contains(f.Id))
            .Select(f => new { Favorite = f, Active = f.AssignedPosition != null && f.AssignedPosition.IsActive })
            .ToListAsync(ct);
        if (favorites.Count != ids.Count)
            throw new InvalidOperationException("Seçtiğin favorilerden biri artık yok. Listeyi yenile.");

        var created = new List<Guid>();
        foreach (var f in favorites.OrderBy(f => f.Favorite.SortOrder))
        {
            var task = new TaskItem
            {
                BranchId = request.BranchId,
                Title = f.Favorite.Title,
                Description = f.Favorite.Description,
                DueDate = request.DueDate,
                Priority = f.Favorite.Priority,
                Category = f.Favorite.Category,
                RequiresPhoto = f.Favorite.RequiresPhoto,
                AssignedUserId = request.AssignedUserId,
                // Kullanımdan kalkmış pozisyona atanmaz; görev havuzda açılır.
                AssignedPositionId = request.AssignedUserId is null && f.Active ? f.Favorite.AssignedPositionId : null,
                CreatedByUserId = _currentUser.GetUserId()
            };
            await TaskAssignment.AddAsync(_db, task, ct);
            created.Add(task.Id);
        }
        await _db.SaveChangesAsync(ct);
        return new CreateTasksFromFavoritesResult(created);
    }
}
