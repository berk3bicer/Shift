using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftTrades;

public record MyShiftTradesQuery() : IRequest<IReadOnlyList<ShiftTradeDto>>;
public record PendingShiftTradesQuery() : IRequest<IReadOnlyList<ShiftTradeDto>>;
public record TradeColleaguesQuery() : IRequest<IReadOnlyList<TradeColleagueDto>>;
public record TradeShiftOptionsQuery(Guid UserId) : IRequest<IReadOnlyList<TradeShiftDto>>;

public class ShiftTradeQueryHandlers :
    IRequestHandler<MyShiftTradesQuery, IReadOnlyList<ShiftTradeDto>>,
    IRequestHandler<PendingShiftTradesQuery, IReadOnlyList<ShiftTradeDto>>,
    IRequestHandler<TradeColleaguesQuery, IReadOnlyList<TradeColleagueDto>>,
    IRequestHandler<TradeShiftOptionsQuery, IReadOnlyList<TradeShiftDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ShiftTradeQueryHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    private Guid Me => _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    public async Task<IReadOnlyList<ShiftTradeDto>> Handle(MyShiftTradesQuery q, CancellationToken ct)
    {
        var me = Me;
        var trades = await _db.ShiftTrades.Where(t => t.RequesterUserId == me || t.TargetUserId == me)
            .OrderByDescending(t => t.CreatedAt).Take(50).ToListAsync(ct);
        return await ShiftTradeRules.ToDtosAsync(_db, trades, BusinessTime.Now(), ct);
    }

    public async Task<IReadOnlyList<ShiftTradeDto>> Handle(PendingShiftTradesQuery q, CancellationToken ct)
    {
        var scope = await Common.Authorization.AccessScope.LoadAsync(_db, _currentUser, ct);
        var mine = scope.BranchIds;
        var me = scope.UserId;
        var subordinates = scope.SubordinateIds(_db);
        var trades = await _db.ShiftTrades
            .Where(t => t.Status == TradeStatus.AwaitingManager
                     && t.RequesterUserId != me && t.TargetUserId != me
                     && (scope.IsOwner || mine.Contains(t.BranchId))
                     && subordinates.Contains(t.RequesterUserId) && subordinates.Contains(t.TargetUserId))
            .OrderBy(t => t.CreatedAt).ToListAsync(ct);
        var now = BusinessTime.Now();
        var dtos = await ShiftTradeRules.ToDtosAsync(_db, trades, now, ct);
        // Vardiyalarından biri bitmiş takas artık yapılamaz; onay kuyruğunda durmaz.
        dtos.RemoveAll(t => t.RequesterShifts.Concat(t.TargetShifts).Any(s => s.EndTime <= now));
        for (var i = 0; i < dtos.Count; i++)
        {
            var t = dtos[i];
            dtos[i] = t with
            {
                Warnings = [.. await ReceiverWarningsAsync(t.TargetUserId, t.TargetName, t.RequesterShifts, t.TargetShifts, ct),
                            .. await ReceiverWarningsAsync(t.RequesterUserId, t.RequesterName, t.TargetShifts, t.RequesterShifts, ct)]
            };
        }
        return dtos;
    }

    private async Task<IEnumerable<string>> ReceiverWarningsAsync(
        Guid userId, string name, IReadOnlyList<TradeShiftDto> incoming, IReadOnlyList<TradeShiftDto> leaving, CancellationToken ct)
    {
        var warnings = new List<string>();
        foreach (var s in incoming)
            if (await PersonAvailability.UnavailableAsync(_db, userId, s.StartTime, s.EndTime, ct))
                warnings.Add($"{name}: {DateText.Shift(s.StartTime, s.EndTime)} için müsait olmadığını bildirmişti.");
        var issues = await LaborCompliance.ForAssignmentAsync(_db, userId,
            incoming.Select(s => new PlannedShift(s.Id, s.StartTime, s.EndTime)).ToList(),
            leaving.Select(s => s.Id).ToList(), ct);
        return warnings.Concat(issues.Select(i => $"{name}: {i.Message}"));
    }

    // Takas önerebileceğim kişiler: aynı şubede çalışan aktif personel.
    public async Task<IReadOnlyList<TradeColleagueDto>> Handle(TradeColleaguesQuery q, CancellationToken ct)
    {
        var me = Me;
        var branches = await _db.UserBranches.Where(ub => ub.UserId == me).Select(ub => ub.BranchId).ToListAsync(ct);
        return await _db.Users
            .Where(u => u.IsActive && u.Id != me
                     && _db.UserBranches.Any(ub => ub.UserId == u.Id && branches.Contains(ub.BranchId)))
            .OrderBy(u => u.FullName)
            .Select(u => new TradeColleagueDto(u.Id, u.FullName, u.Position != null ? u.Position.Name : null))
            .ToListAsync(ct);
    }

    // Bir kişinin (ben ya da aynı şubedeki meslektaş) takasa açık, başlamamış vardiyaları.
    public async Task<IReadOnlyList<TradeShiftDto>> Handle(TradeShiftOptionsQuery q, CancellationToken ct)
    {
        var me = Me;
        if (q.UserId != me)
        {
            var branches = await _db.UserBranches.Where(ub => ub.UserId == me).Select(ub => ub.BranchId).ToListAsync(ct);
            if (!await _db.UserBranches.AnyAsync(ub => ub.UserId == q.UserId && branches.Contains(ub.BranchId), ct))
                throw new Common.Exceptions.ForbiddenAccessException("Bu personelin vardiyalarını göremezsin.");
        }
        var now = BusinessTime.Now();
        var to = now.AddDays(56);
        var busy = await _db.ShiftTrades
            .Where(t => t.Status == TradeStatus.AwaitingColleague || t.Status == TradeStatus.AwaitingManager)
            .Select(t => new { t.RequesterShiftId, t.TargetShiftId }).ToListAsync(ct);
        var busyIds = busy.SelectMany(b => new[] { b.RequesterShiftId, b.TargetShiftId }).Where(i => i != null).Select(i => i!.Value).ToHashSet();

        var shifts = await _db.Shifts
            .Where(s => s.UserId == q.UserId && s.StartTime > now && s.StartTime < to
                     && (s.Status == ShiftStatus.Published || s.Status == ShiftStatus.Filled))
            .OrderBy(s => s.StartTime)
            .Select(s => new TradeShiftDto(s.Id, s.StartTime, s.EndTime, s.Position.Name, s.Branch.Name, s.Position.ColorCode))
            .ToListAsync(ct);
        return shifts.Where(s => !busyIds.Contains(s.Id)).ToList();
    }
}
