using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Application.Common.Services;

public record FillItem(Guid PositionId, Guid? UserId, DateTime Start, DateTime End, string? Notes = null);

// Copied: eklenen taslak. Skipped: zaten karşılanan ya da eklenemeyen. Reasons: atlanma nedenleri.
// Warnings: açık bırakılan vardiyalar ve müsaitlik uyarıları. ShiftIds: eklenenler (geri almak için).
public record FillResult(
    int Copied, int Skipped, IReadOnlyList<string> Reasons, IReadOnlyList<string> Warnings, IReadOnlyList<Guid> ShiftIds);

// Bir haftayı TASLAK vardiyalarla doldurur (hafta kopyalama ve şablon ortak kullanır).
// İhtiyaç kaybolmasın: kişi izinli, ayrılmış ya da başka şubede çalışıyorsa vardiya AÇIK eklenir.
// Aynı hafta iki kez doldurulursa yinelenen vardiya açılmaz.
public static class WeekFiller
{
    public static async Task<FillResult> FillAsync(
        IShiftDbContext db, IShiftRuleChecker rules, bool callerIsOwner, Guid branchId,
        IReadOnlyList<FillItem> items, CancellationToken ct)
    {
        if (items.Count == 0) return new FillResult(0, 0, [], [], []);

        var from = items.Min(i => i.Start);
        var to = items.Max(i => i.End);
        var userIds = items.Where(i => i.UserId != null).Select(i => i.UserId!.Value).Distinct().ToList();
        var positionIds = items.Select(i => i.PositionId).Distinct().ToList();

        var people = await db.Users.Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, u.FullName, Left = !u.IsActive && (u.PasswordHash != string.Empty || u.ErasedAt != null || u.DeactivatedAt != null) })  // ayrılmış; hesabı açılmamış değil
            .ToDictionaryAsync(u => u.Id, ct);
        var members = (await db.UserBranches.Where(ub => ub.BranchId == branchId && userIds.Contains(ub.UserId))
            .Select(ub => ub.UserId).ToListAsync(ct)).ToHashSet();
        var positions = await db.Positions.Where(p => positionIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id, ct);
        var (firstDay, lastDay) = (DateOnly.FromDateTime(from), DateOnly.FromDateTime(to));
        var leaves = await db.TimeOffRequests
            .Where(t => userIds.Contains(t.UserId) && t.Status == TimeOffStatus.Approved
                     && t.StartDate <= lastDay && t.EndDate >= firstDay)
            .Select(t => new { t.UserId, t.StartDate, t.EndDate }).ToListAsync(ct);

        // Hedef aralıkta zaten olanlar: şubenin bütün vardiyaları + bu kişilerin diğer şubelerdekileri.
        var planned = await db.Shifts
            .Where(s => s.StartTime < to && s.EndTime > from
                     && (s.BranchId == branchId || (s.UserId != null && userIds.Contains(s.UserId.Value))))
            .Select(s => new Existing(s.Id, s.BranchId, s.PositionId, s.UserId, s.StartTime, s.EndTime)).ToListAsync(ct);

        int skipped = 0;
        var added = new List<Guid>();
        var reasons = new List<string>();
        var warnings = new List<string>();
        var leftOpen = new Dictionary<string, int>();   // "Ayşe izinli" → kaç vardiyası açık kaldı

        // Önce birebir aynıları eşle; her mevcut vardiya en çok bir ihtiyacı karşılar.
        var free = planned.Where(p => p.BranchId == branchId).ToList();
        bool Claim(FillItem i, bool samePerson)
        {
            var hit = free.FirstOrDefault(p => p.PositionId == i.PositionId && p.Start == i.Start && p.End == i.End
                                            && (!samePerson || p.UserId == i.UserId));
            return hit is not null && free.Remove(hit);
        }
        var todo = new List<FillItem>();
        foreach (var i in items.OrderBy(i => i.Start))
            if (Claim(i, samePerson: true)) Skip("Aynısı bu haftada zaten var.");
            else todo.Add(i);

        foreach (var i in todo)
        {
            if (!positions.TryGetValue(i.PositionId, out var position) || !position.IsActive)
            {
                Skip($"{position?.Name ?? "Silinmiş"} pozisyonu kapalı olduğu için vardiyası atlandı.");
                continue;
            }

            var userId = i.UserId;
            if (userId is { } uid)
            {
                var person = people.GetValueOrDefault(uid);
                var clash = planned.Where(p => p.UserId == uid && p.Start < i.End && p.End > i.Start).ToList();
                if (clash.Any(p => p.BranchId == branchId))
                {
                    Skip($"{person?.FullName}: o saatte zaten vardiyası var.");
                    continue;
                }
                var first = DateOnly.FromDateTime(i.Start);
                var last = DateOnly.FromDateTime(i.End.AddTicks(-1));
                var why = person is null || person.Left ? "artık ekipte değil"
                    : !callerIsOwner && !members.Contains(uid) ? "bu şubede çalışmıyor"
                    : leaves.Any(l => l.UserId == uid && l.StartDate <= last && l.EndDate >= first) ? "izinli"
                    : clash.Count > 0 ? "o saatte başka şubede"
                    : null;
                if (why is not null)
                {
                    var key = $"{person?.FullName ?? "Silinmiş personel"} {why}";
                    // İhtiyaç bu arada başka biriyle karşılanmışsa ikinci kez açma.
                    if (Claim(i, samePerson: false)) { Skip("Aynısı bu haftada zaten var."); continue; }
                    leftOpen[key] = leftOpen.GetValueOrDefault(key) + 1;
                    userId = null;
                }
                else
                {
                    foreach (var w in await rules.CheckAsync(uid, i.Start, i.End, null, ct)) Warn($"{person!.FullName}, {i.Start.ToString("d MMMM dddd", Turkish)}: {w}");
                }
            }
            else if (Claim(i, samePerson: false))
            {
                Skip("Aynısı bu haftada zaten var.");
                continue;
            }

            var shift = new ShiftEntity
            {
                BranchId = branchId, PositionId = i.PositionId, UserId = userId,
                StartTime = i.Start, EndTime = i.End, Notes = i.Notes, Status = ShiftStatus.Draft
            };
            db.Shifts.Add(shift);
            await db.SaveChangesAsync(ct);   // sonraki kontroller bu vardiyayı da görsün (istek tek işlem içinde çalışır)
            planned.Add(new Existing(shift.Id, branchId, i.PositionId, userId, i.Start, i.End));
            added.Add(shift.Id);
        }

        return new FillResult(added.Count, skipped, reasons,
            leftOpen.Select(x => $"{x.Key}: {x.Value} vardiyası açık bırakıldı.").Concat(warnings).ToList(), added);

        void Skip(string why) { skipped++; if (reasons.Count < 5 && !reasons.Contains(why)) reasons.Add(why); }
        void Warn(string text) { if (!warnings.Contains(text)) warnings.Add(text); }
    }

    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    private sealed record Existing(Guid Id, Guid BranchId, Guid PositionId, Guid? UserId, DateTime Start, DateTime End);
}
