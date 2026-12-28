using Shift.Application.Common.Services.Overtime;

namespace Shift.Application.Common.Services;

public enum LeaveMovementKind
{
    Opening = 0,
    Entitlement = 1,
    Leave = 2,
    Adjustment = 3
}

// Approved yıllık izin. Deducted boşsa gün sayısı hesaplanır (bakiyeden önce onaylanan kayıtlar).
public record LeaveSpan(Guid Id, DateOnly From, DateOnly To, decimal? Deducted);

// Days işaretlidir (izin eksi). Year: kaçıncı yılın hakkı. Id: izin talebi ya da defter satırı.
public record LeaveMovement(
    LeaveMovementKind Kind, DateOnly Date, decimal Days, int? Year = null, LeaveSpan? Leave = null,
    Guid? EntryId = null, string? Note = null, Guid? AddedByUserId = null);

public record LeaveLine(LeaveMovementKind Kind, DateOnly Date, decimal Days, Guid Id, string? Note, Guid AddedBy, DateTime At = default);

public record LeaveState(
    decimal Remaining, decimal UsedThisLeaveYear, decimal Planned, DateOnly NextDate, int NextDays,
    IReadOnlyList<LeaveMovement> Movements);

// Yıllık ücretli izin: 4857 sayılı İş Kanunu md. 53 (süre) ve md. 56 (tatiller izinden sayılmaz).
public static class LeaveRules
{
    public static int Entitlement(int completedYears, bool minimumTwenty)
    {
        if (completedYears < 1) return 0;
        var days = completedYears <= 5 ? 14 : completedYears < 15 ? 20 : 26;
        return minimumTwenty ? Math.Max(20, days) : days;
    }

    // İzinden düşen gün. Resmi tatil sayılmaz, yarım gün tatil yarım sayılır, hafta tatili sayılmaz.
    // Hafta tatili değişkense (null) her tam 7 günlük blok için bir gün düşülür.
    public static decimal CountDays(DateOnly from, DateOnly to, DayOfWeek? restDay)
    {
        decimal total = 0, block = 0;
        var working = false;
        var inBlock = 0;
        for (var day = from; day <= to; day = day.AddDays(1))
        {
            var holiday = HolidayCalendar.StartsAt(day);
            var value = day.DayOfWeek == restDay ? 0m : holiday is null ? 1m : holiday == TimeOnly.MinValue ? 0m : 0.5m;
            block += value;
            working |= holiday is null;
            if (++inBlock < 7) continue;
            total += restDay is null && working ? Math.Max(0, block - 1) : block;
            (block, working, inBlock) = (0, false, 0);
        }
        return total + block;
    }

    public static bool IsHalfStep(decimal days) => days % 0.5m == 0;

    // Onayda yazılacak gün: yönetici elle verdiyse o, vermediyse hesap.
    public static decimal Deducted(decimal? days, DateOnly from, DateOnly to, DayOfWeek? restDay)
    {
        if (days is not { } d) return CountDays(from, to, restDay);
        if (d <= 0 || d > to.DayNumber - from.DayNumber + 1 || !IsHalfStep(d))
            throw new InvalidOperationException("Düşülecek gün sıfırdan büyük, izin süresinden uzun olmayan ve yarımın katı olmalı.");
        return d;
    }

    // Bakiyeden düşen kısım: açılış bakiyesinden önceki günler zaten o rakamın içindedir.
    public static decimal Used(LeaveSpan leave, DateOnly? openingDate, DayOfWeek? restDay)
    {
        if (openingDate is not { } opening || leave.From >= opening)
            return leave.Deducted ?? CountDays(leave.From, leave.To, restDay);
        if (leave.To < opening) return 0;
        var part = CountDays(opening, leave.To, restDay);
        return Math.Min(part, leave.Deducted ?? part);
    }

    // İşe giriş yoksa bakiye hesaplanamaz (null).
    public static LeaveState? State(
        DateOnly? start, bool minimumTwenty, DayOfWeek? restDay,
        IReadOnlyCollection<LeaveLine> entries, IReadOnlyCollection<LeaveSpan> leaves, DateOnly asOf)
    {
        if (start is not { } hired) return null;
        var opening = entries.FirstOrDefault(e => e.Kind == LeaveMovementKind.Opening);
        var movements = new List<LeaveMovement>();
        if (opening is not null)
            movements.Add(new(LeaveMovementKind.Opening, opening.Date, opening.Days, EntryId: opening.Id, AddedByUserId: opening.AddedBy));

        // Hak her yıl dönümünde doğar (29 Şubat girişi normal yılda 28 Şubat).
        var year = 1;
        var yearStart = hired;
        for (; hired.AddYears(year) <= asOf; year++)
        {
            yearStart = hired.AddYears(year);
            if (opening is null || yearStart > opening.Date)
                movements.Add(new(LeaveMovementKind.Entitlement, yearStart, Entitlement(year, minimumTwenty), Year: year));
        }

        // Kalan gün yeniden yazılınca önceki düzeltmeler (aynı gün yapılmış olsa da) o rakamın içindedir.
        movements.AddRange(entries
            .Where(e => e.Kind == LeaveMovementKind.Adjustment && (opening is null || e.At >= opening.At))
            .Select(e => new LeaveMovement(LeaveMovementKind.Adjustment, e.Date, e.Days, EntryId: e.Id, Note: e.Note, AddedByUserId: e.AddedBy)));
        movements.AddRange(leaves
            .Where(l => opening is null || l.To >= opening.Date)
            .Select(l => new LeaveMovement(LeaveMovementKind.Leave, l.From, -Used(l, opening?.Date, restDay), Leave: l)));

        var planned = leaves.Where(l => l.From > asOf).Sum(l => Used(l, opening?.Date, restDay));
        var usedThisYear = leaves.Where(l => l.From >= yearStart && l.From <= asOf).Sum(l => Used(l, null, restDay));
        return new LeaveState(
            movements.Sum(m => m.Days), usedThisYear, planned, hired.AddYears(year), Entitlement(year, minimumTwenty),
            movements.OrderBy(m => m.Kind != LeaveMovementKind.Opening).ThenBy(m => m.Date).ThenBy(m => m.Kind).ToList());
    }
}
