using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Training;

// Beceri tablosu: şubenin kartları × ekibi.
public record TrainingBoardQuery(Guid BranchId) : IRequest<TrainingBoardDto>;
public record TrainingBoardDto(IReadOnlyList<TrainingCardDto> Cards, IReadOnlyList<TrainingPersonDto> People);
// StartedOn: ilk giriş yaptığı gün, hiç giriş yoksa ekibe eklendiği gün.
public record TrainingPersonDto(
    Guid UserId, string Name, Guid? PositionId, string? PositionName, DateOnly StartedOn, bool CanMark, IReadOnlyList<TrainingMarkDto> Marks);
public record TrainingMarkDto(Guid CardId, DateTime? ReadyAt, DateTime? ApprovedAt, string? ApprovedBy);

// Personelin kendi kartları + bildiği işte onayını bekleyen arkadaşları.
public record MyTrainingQuery : IRequest<MyTrainingDto>;
public record MyTrainingDto(int DayNo, IReadOnlyList<MyCardDto> Cards, IReadOnlyList<WaitingDto> Waiting);
public record MyCardDto(TrainingCardDto Card, DateTime? ReadyAt, DateTime? ApprovedAt, string? ApprovedBy);
public record WaitingDto(Guid CardId, string CardTitle, Guid UserId, string Name, DateTime ReadyAt);

public record MarkTrainingReadyCommand(Guid CardId, bool Ready) : IRequest;
public record ApproveTrainingCommand(Guid CardId, Guid UserId, bool Approved) : IRequest;

public class TrainingHandlers :
    IRequestHandler<TrainingBoardQuery, TrainingBoardDto>, IRequestHandler<MyTrainingQuery, MyTrainingDto>,
    IRequestHandler<MarkTrainingReadyCommand>, IRequestHandler<ApproveTrainingCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IFileStorage _storage;

    public TrainingHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, IFileStorage storage)
    {
        _db = db;
        _currentUser = currentUser;
        _storage = storage;
    }

    private Guid Me => _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    private async Task<Dictionary<Guid, DateOnly>> StartsAsync(List<Guid> users, CancellationToken ct)
    {
        var first = await _db.TimeClocks.Where(t => users.Contains(t.UserId)).GroupBy(t => t.UserId)
            .Select(g => new { g.Key, At = g.Min(t => t.CheckInTime) }).ToDictionaryAsync(x => x.Key, x => x.At, ct);
        var added = await _db.Users.Where(u => users.Contains(u.Id)).Select(u => new { u.Id, u.CreatedAt }).ToListAsync(ct);
        return added.ToDictionary(u => u.Id, u => DateOnly.FromDateTime(first.TryGetValue(u.Id, out var at) ? at : BusinessTime.FromUtc(u.CreatedAt)));
    }

    public async Task<TrainingBoardDto> Handle(TrainingBoardQuery r, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var cards = await TrainingRules.ToDtosAsync(_db, _storage, _db.TrainingCards.For([r.BranchId]), ct);
        var people = await _db.Users
            // Sahip şubeye bağlı değildir; bu şubede vardiyası olduysa (tezgâha kendi geçiyorsa) tabloda yer alır.
            .Where(u => u.IsActive && !_db.UserRoles.Any(x => x.UserId == u.Id && x.Role.Type == RoleType.Supplier)
                     && (_db.UserBranches.Any(b => b.UserId == u.Id && b.BranchId == r.BranchId)
                         || (_db.UserRoles.Any(x => x.UserId == u.Id && x.Role.Type == RoleType.Owner)
                             && _db.Shifts.Any(s => s.UserId == u.Id && s.BranchId == r.BranchId))))
            .OrderBy(u => u.FullName)
            .Select(u => new { u.Id, u.FullName, u.PositionId, Position = u.Position != null ? u.Position.Name : null }).ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();
        var cardIds = cards.Select(c => c.Id).ToList();
        var marks = (await _db.TrainingProgresses.Where(p => ids.Contains(p.UserId) && cardIds.Contains(p.CardId))
            .Select(p => new { p.UserId, Mark = new TrainingMarkDto(p.CardId, p.ReadyAt, p.ApprovedAt, p.ApprovedByUser != null ? p.ApprovedByUser.FullName : null) })
            .ToListAsync(ct)).ToLookup(p => p.UserId, p => p.Mark);
        var starts = await StartsAsync(ids, ct);
        var mine = await me.TraineeIds(_db).Where(id => ids.Contains(id)).ToListAsync(ct);
        return new TrainingBoardDto(cards, people.Select(p => new TrainingPersonDto(
            p.Id, p.FullName, p.PositionId, p.Position, starts[p.Id], mine.Contains(p.Id), marks[p.Id].ToList())).ToList());
    }

    public async Task<MyTrainingDto> Handle(MyTrainingQuery r, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var branches = me.BranchIds;
        var position = await _db.Users.Where(u => u.Id == me.UserId).Select(u => u.PositionId).FirstAsync(ct);
        var progress = await _db.TrainingProgresses.Where(p => p.UserId == me.UserId)
            .Select(p => new { p.CardId, p.ReadyAt, p.ApprovedAt, By = p.ApprovedByUser != null ? p.ApprovedByUser.FullName : null })
            .ToDictionaryAsync(p => p.CardId, ct);
        // Pozisyonunun kartları + başlanmış olanlar (pozisyonu değişse de bildiği iş kaybolmaz).
        var started = progress.Keys.ToList();
        var cards = await TrainingRules.ToDtosAsync(_db, _storage, _db.TrainingCards.For(branches)
            .Where(c => c.PositionId == null || c.PositionId == position || started.Contains(c.Id)), ct);

        var known = progress.Values.Where(p => p.ApprovedAt != null).Select(p => p.CardId).ToList();
        var waiting = await _db.TrainingProgresses
            .Where(p => known.Contains(p.CardId) && p.Card.IsActive && p.UserId != me.UserId && p.ReadyAt != null && p.ApprovedAt == null && p.User.IsActive
                     && _db.UserBranches.Any(b => b.UserId == p.UserId && branches.Contains(b.BranchId)))
            .OrderBy(p => p.ReadyAt)
            .Select(p => new WaitingDto(p.CardId, p.Card.Title, p.UserId, p.User.FullName, p.ReadyAt!.Value)).ToListAsync(ct);

        var start = (await StartsAsync([me.UserId], ct))[me.UserId];
        return new MyTrainingDto(DateOnly.FromDateTime(BusinessTime.Now()).DayNumber - start.DayNumber + 1,
            cards.Select(c => progress.TryGetValue(c.Id, out var p) ? new MyCardDto(c, p.ReadyAt, p.ApprovedAt, p.By) : new MyCardDto(c, null, null, null)).ToList(),
            waiting);
    }

    private async Task<TrainingProgress> ProgressAsync(Guid cardId, Guid userId, CancellationToken ct)
    {
        if (await _db.TrainingProgresses.FirstOrDefaultAsync(p => p.CardId == cardId && p.UserId == userId, ct) is { } p)
        {
            p.UpdatedAt = DateTime.UtcNow;
            return p;
        }
        _db.TrainingProgresses.Add(p = new TrainingProgress { CardId = cardId, UserId = userId });
        return p;
    }

    private async Task<TrainingCard> CardAsync(Guid id, CancellationToken ct)
        => await _db.TrainingCards.FirstOrDefaultAsync(c => c.Id == id && c.IsActive, ct) ?? throw new InvalidOperationException("Bu kart kaldırılmış.");

    public async Task Handle(MarkTrainingReadyCommand r, CancellationToken ct)
    {
        var me = Me;
        var card = await CardAsync(r.CardId, ct);
        var p = await ProgressAsync(card.Id, me, ct);
        if (p.ApprovedAt != null || (p.ReadyAt != null) == r.Ready) return;
        p.ReadyAt = r.Ready ? DateTime.UtcNow : null;
        if (r.Ready)
        {
            // Onaylayabilecek en yakın kişiler (AccessScope.TraineeIds'in tersi); hiç yoksa sahip.
            var scope = await AccessScope.LoadAsync(_db, _currentUser, ct);
            var branches = scope.BranchIds;
            var (role, team) = (scope.Role, scope.Role is RoleType.AssistantManager or RoleType.Staff);
            var manager = team || (role == RoleType.Custom && !scope.UnderOwner);
            var leads = await _db.UserRoles
                .Where(x => ((x.Role.Type == RoleType.Manager && manager)
                             || (x.Role.Type == RoleType.AssistantManager && role == RoleType.Staff)
                             || (x.Role.Type == RoleType.Trainer && (team || role == RoleType.Custom))
                             || (team && x.User.CustomRole != null && (x.User.CustomRole.Permissions & Permission.Training) != 0))
                         && x.UserId != me && x.User.IsActive
                         && _db.UserBranches.Any(b => b.UserId == x.UserId && branches.Contains(b.BranchId)))
                .Select(x => x.UserId).Distinct().ToListAsync(ct);
            leads = await LeaveQuiet.AtWorkAsync(_db, leads, ct);
            if (leads.Count == 0)
                leads = await _db.UserRoles.Where(x => x.Role.Type == RoleType.Owner).Select(x => x.UserId).ToListAsync(ct);
            var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync(ct);
            // Kart bütün şubelere açıksa kişinin tek şubesi; birden çok şubede çalışanınki belirsizdir.
            var branchId = card.BranchId ?? (branches is [var only] ? only : (Guid?)null);
            foreach (var id in leads.Where(id => id != me))
                Notifier.Add(_db, id, NotificationType.TrainingReady, $"{name}, \"{card.Title}\" işini göstermeye hazır.", card.Id, branchId: branchId);
        }
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(ApproveTrainingCommand r, CancellationToken ct)
    {
        var me = Me;
        var card = await CardAsync(r.CardId, ct);
        if (!await _db.Users.AnyAsync(u => u.Id == r.UserId && u.IsActive, ct)) throw new InvalidOperationException("Bu kişi artık ekipte değil.");
        var p = await ProgressAsync(card.Id, r.UserId, ct);
        if ((p.ApprovedAt != null) == r.Approved) return;
        if (r.Approved)
        {
            (p.ApprovedAt, p.ApprovedByUserId) = (DateTime.UtcNow, me);
            // Yönetici eski ekibin bildiklerini topluca işaretlerken kimseye bildirim yağmasın: yalnız "hazırım" diyene haber gider.
            if (p.ReadyAt != null)
            {
                var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync(ct);
                Notifier.Add(_db, r.UserId, NotificationType.TrainingApproved, $"{name} onayladı: \"{card.Title}\" artık senin de işin.", card.Id, branchId: card.BranchId);
            }
        }
        else (p.ApprovedAt, p.ApprovedByUserId, p.ReadyAt) = (null, null, null);
        await _db.SaveChangesAsync(ct);
    }
}
