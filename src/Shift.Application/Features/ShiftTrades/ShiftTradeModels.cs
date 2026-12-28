using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Application.Features.ShiftTrades;

public record TradeShiftDto(Guid Id, DateTime StartTime, DateTime EndTime, string PositionName, string BranchName, string? PositionColor);

// RequesterShifts = talep edenin VERECEĞİ vardiyalar, TargetShifts = karşı personelin vereceği.
// Hafta takasında (bekleyen durumda) liste anlık hesaplanır; sonuçlanmış hafta takaslarında boştur.
public record ShiftTradeDto(
    Guid Id, int Scope, int Status,
    Guid RequesterUserId, string RequesterName,
    Guid TargetUserId, string TargetName,
    DateOnly? WeekStart, string? Note, DateTime CreatedAt,
    IReadOnlyList<TradeShiftDto> RequesterShifts,
    IReadOnlyList<TradeShiftDto> TargetShifts)
{
    // Onaylanırsa doğacak kanun uyarıları; yalnız yöneticinin onay listesinde dolar.
    public IReadOnlyList<string> Warnings { get; init; } = [];
}

public record TradeColleagueDto(Guid Id, string FullName, string? PositionName);

// Takas kuralları: hangi vardiyalar el değiştirir + çakışma/izin kontrolü. Create, kabul ve
// onay anında AYNI mantık çalışır (talep beklerken durum değişmiş olabilir).
internal static class ShiftTradeRules
{
    public static readonly ShiftStatus[] Tradable = { ShiftStatus.Published, ShiftStatus.Filled };

    public static bool IsTradable(ShiftEntity s) => Tradable.Contains(s.Status);

    // Takasa konu vardiyalar. Hata: sahiplik/durum/geçmiş vardiya.
    public static async Task<(List<ShiftEntity> FromRequester, List<ShiftEntity> FromTarget)> LoadSidesAsync(
        IShiftDbContext db, ShiftTrade t, DateTime now, CancellationToken ct)
    {
        if (t.Scope == TradeScope.Single)
        {
            var req = await db.Shifts.FirstOrDefaultAsync(s => s.Id == t.RequesterShiftId, ct)
                ?? throw new InvalidOperationException("Takas edilecek vardiya bulunamadı.");
            CheckOwned(req, t.RequesterUserId, now, "Verilecek");
            var fromTarget = new List<ShiftEntity>();
            if (t.TargetShiftId is { } tid)
            {
                var tgt = await db.Shifts.FirstOrDefaultAsync(s => s.Id == tid, ct)
                    ?? throw new InvalidOperationException("Karşı tarafın vardiyası bulunamadı.");
                CheckOwned(tgt, t.TargetUserId, now, "İstenen");
                fromTarget.Add(tgt);
            }
            return (new List<ShiftEntity> { req }, fromTarget);
        }

        var start = t.WeekStart!.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var end = start.AddDays(7);
        var inWeek = await db.Shifts
            .Where(s => (s.UserId == t.RequesterUserId || s.UserId == t.TargetUserId)
                     && s.StartTime >= start && s.StartTime < end && s.StartTime > now
                     && Tradable.Contains(s.Status))
            .ToListAsync(ct);
        var a = inWeek.Where(s => s.UserId == t.RequesterUserId).ToList();
        var b = inWeek.Where(s => s.UserId == t.TargetUserId).ToList();
        if (a.Count == 0)
            throw new InvalidOperationException("Bu haftada takas edilecek, henüz başlamamış vardiyan yok.");
        return (a, b);
    }

    private static void CheckOwned(ShiftEntity s, Guid owner, DateTime now, string label)
    {
        if (s.UserId != owner || !IsTradable(s))
            throw new InvalidOperationException($"{label} vardiya artık takas edilemez (sahibi ya da durumu değişmiş).");
        if (s.StartTime <= now)
            throw new InvalidOperationException($"{label} vardiya başlamış ya da geçmiş, takas edilemez.");
    }

    // Takas sonrası her iki tarafın programı çakışmamalı ve izinli günlere vardiya düşmemeli.
    public static async Task ValidateConflictsAsync(
        IShiftDbContext db, ShiftTrade t, List<ShiftEntity> fromRequester, List<ShiftEntity> fromTarget, CancellationToken ct)
    {
        await CheckReceiverAsync(db, t.TargetUserId, incoming: fromRequester, leaving: fromTarget, ct);
        await CheckReceiverAsync(db, t.RequesterUserId, incoming: fromTarget, leaving: fromRequester, ct);
    }

    private static async Task CheckReceiverAsync(
        IShiftDbContext db, Guid receiverId, List<ShiftEntity> incoming, List<ShiftEntity> leaving, CancellationToken ct)
    {
        if (incoming.Count == 0) return;
        var name = await db.Users.Where(u => u.Id == receiverId).Select(u => u.FullName).FirstOrDefaultAsync(ct) ?? "Personel";
        var min = incoming.Min(s => s.StartTime).AddDays(-1);
        var max = incoming.Max(s => s.EndTime).AddDays(1);
        var leavingIds = leaving.Select(s => s.Id).ToHashSet();
        // Durumuna bakılmaz: havuza bıraktığı ama kimsenin almadığı vardiya da hâlâ onundur.
        var others = await db.Shifts
            .Where(s => s.UserId == receiverId && s.StartTime < max && s.EndTime > min)
            .ToListAsync(ct);
        var remaining = others.Where(s => !leavingIds.Contains(s.Id)).ToList();

        foreach (var s in incoming)
        {
            var clash = remaining.FirstOrDefault(o => o.StartTime < s.EndTime && s.StartTime < o.EndTime)
                ?? incoming.FirstOrDefault(o => o.Id != s.Id && o.StartTime < s.EndTime && s.StartTime < o.EndTime);
            if (clash is not null)
                throw new InvalidOperationException($"{name} için {DateText.Shift(s.StartTime, s.EndTime)} vardiyası başka bir vardiyayla çakışıyor.");

            if (await PersonAvailability.OnLeaveAsync(db, receiverId, s.StartTime, s.EndTime, ct))
                throw new InvalidOperationException($"{name} {DateText.Days(DateOnly.FromDateTime(s.StartTime), DateOnly.FromDateTime(s.StartTime))} tarihinde izinli.");
        }
    }

    public static string Describe(ShiftTrade t, List<ShiftEntity> fromRequester)
        => t.Scope == TradeScope.Week
            ? $"{DateText.Days(t.WeekStart!.Value, t.WeekStart.Value.AddDays(6))} haftasının tüm vardiyaları"
            : $"{DateText.Shift(fromRequester[0].StartTime, fromRequester[0].EndTime)} vardiyası";

    public static async Task<List<ShiftTradeDto>> ToDtosAsync(
        IShiftDbContext db, List<ShiftTrade> trades, DateTime now, CancellationToken ct)
    {
        var userIds = trades.SelectMany(t => new[] { t.RequesterUserId, t.TargetUserId }).Distinct().ToList();
        var names = await db.Users.Where(u => userIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);

        var singleIds = trades.SelectMany(t => new[] { t.RequesterShiftId, t.TargetShiftId }).Where(i => i != null).Select(i => i!.Value).Distinct().ToList();
        var singles = await db.Shifts.Where(s => singleIds.Contains(s.Id))
            .Select(s => new { s.Id, s.StartTime, s.EndTime, Pos = s.Position.Name, Br = s.Branch.Name, Color = s.Position.ColorCode }).ToListAsync(ct);
        var singleMap = singles.ToDictionary(s => s.Id, s => new TradeShiftDto(s.Id, s.StartTime, s.EndTime, s.Pos, s.Br, s.Color));

        var result = new List<ShiftTradeDto>();
        foreach (var t in trades)
        {
            var mine = new List<TradeShiftDto>();
            var theirs = new List<TradeShiftDto>();
            if (t.Scope == TradeScope.Single)
            {
                if (t.RequesterShiftId is { } a && singleMap.TryGetValue(a, out var da)) mine.Add(da);
                if (t.TargetShiftId is { } b && singleMap.TryGetValue(b, out var db2)) theirs.Add(db2);
            }
            else if (t.Status is TradeStatus.AwaitingColleague or TradeStatus.AwaitingManager)
            {
                try
                {
                    var (fa, fb) = await LoadSidesAsync(db, t, now, ct);
                    mine = await BriefAsync(db, fa, ct);
                    theirs = await BriefAsync(db, fb, ct);
                }
                catch (InvalidOperationException) { /* hafta boşalmış: liste boş görünür */ }
            }
            result.Add(new ShiftTradeDto(t.Id, (int)t.Scope, (int)t.Status,
                t.RequesterUserId, names.GetValueOrDefault(t.RequesterUserId, "?"),
                t.TargetUserId, names.GetValueOrDefault(t.TargetUserId, "?"),
                t.WeekStart, t.Note, t.CreatedAt, mine, theirs));
        }
        return result;
    }

    private static async Task<List<TradeShiftDto>> BriefAsync(IShiftDbContext db, List<ShiftEntity> shifts, CancellationToken ct)
    {
        var ids = shifts.Select(s => s.Id).ToList();
        return (await db.Shifts.Where(s => ids.Contains(s.Id)).OrderBy(s => s.StartTime)
            .Select(s => new { s.Id, s.StartTime, s.EndTime, Pos = s.Position.Name, Br = s.Branch.Name, Color = s.Position.ColorCode }).ToListAsync(ct))
            .Select(s => new TradeShiftDto(s.Id, s.StartTime, s.EndTime, s.Pos, s.Br, s.Color)).ToList();
    }
}
