using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Training;

// "Her an bilen biri olsun" denen işler için, planda onu bilen kimsenin olmadığı saatler. Yalnız bilgi verir.
public record SkillGapsQuery(Guid BranchId, DateTime From, DateTime To) : IRequest<IReadOnlyList<SkillGapDto>>;
// KnownBy boşsa henüz kimse işaretlenmemiştir; saat saat uyarı üretilmez.
public record SkillGapDto(Guid CardId, string Title, IReadOnlyList<string> KnownBy, IReadOnlyList<GapDto> Gaps);
public record GapDto(DateTime Start, DateTime End, IReadOnlyList<string> OnShift);

public class SkillGapsHandler : IRequestHandler<SkillGapsQuery, IReadOnlyList<SkillGapDto>>
{
    public const int MinGapMinutes = 30;   // devir teslimdeki küçük boşluk sayılmaz

    private readonly IShiftDbContext _db;

    public SkillGapsHandler(IShiftDbContext db) => _db = db;

    public async Task<IReadOnlyList<SkillGapDto>> Handle(SkillGapsQuery r, CancellationToken ct)
    {
        var cards = await _db.TrainingCards.For([r.BranchId]).Where(c => c.NeededOnShift).OrderBy(c => c.Title).ToListAsync(ct);
        if (cards.Count == 0) return [];
        var ids = cards.Select(c => c.Id).ToList();
        var known = (await _db.TrainingProgresses.Where(p => ids.Contains(p.CardId) && p.ApprovedAt != null && p.User.IsActive)
            .Select(p => new { p.CardId, p.UserId, p.User.FullName, Here = _db.UserBranches.Any(b => b.UserId == p.UserId && b.BranchId == r.BranchId) })
            .ToListAsync(ct)).ToLookup(p => p.CardId);
        var shifts = await _db.Shifts.Where(s => s.BranchId == r.BranchId && s.UserId != null && s.StartTime < r.To && s.EndTime > r.From)
            .OrderBy(s => s.StartTime).Select(s => new Slot(s.UserId!.Value, s.User!.FullName, s.PositionId, s.StartTime, s.EndTime)).ToListAsync(ct);

        var result = new List<SkillGapDto>();
        foreach (var c in cards)
        {
            var knowers = known[c.Id].Select(k => k.UserId).ToHashSet();
            var names = known[c.Id].Where(k => k.Here).Select(k => k.FullName).Order().ToList();
            if (knowers.Count == 0) { result.Add(new SkillGapDto(c.Id, c.Title, [], [])); continue; }
            var gaps = Gaps(shifts.Where(s => c.PositionId is null || s.PositionId == c.PositionId).ToList(),
                shifts.Where(s => knowers.Contains(s.UserId)).ToList(), r.From, r.To);
            if (gaps.Count > 0) result.Add(new SkillGapDto(c.Id, c.Title, names, gaps));
        }
        return result;
    }

    public sealed record Slot(Guid UserId, string Name, Guid PositionId, DateTime Start, DateTime End);

    // İşin yapıldığı saatlerden, bilenin vardiyada olduğu saatleri çıkarır.
    public static List<GapDto> Gaps(List<Slot> work, List<Slot> cover, DateTime from, DateTime to)
    {
        var cuts = work.Concat(cover).SelectMany(s => new[] { s.Start, s.End }).Append(from).Append(to)
            .Where(t => t >= from && t <= to).Distinct().Order().ToList();
        var gaps = new List<GapDto>();
        for (var i = 0; i + 1 < cuts.Count; i++)
        {
            var (a, b) = (cuts[i], cuts[i + 1]);
            var on = work.Where(s => s.Start < b && s.End > a).Select(s => s.Name).Distinct().ToList();
            if (on.Count == 0 || cover.Any(s => s.Start < b && s.End > a)) continue;
            if (gaps.Count > 0 && gaps[^1].End == a) gaps[^1] = new GapDto(gaps[^1].Start, b, gaps[^1].OnShift.Union(on).ToList());
            else gaps.Add(new GapDto(a, b, on));
        }
        return gaps.Where(g => (g.End - g.Start).TotalMinutes >= MinGapMinutes).ToList();
    }
}
