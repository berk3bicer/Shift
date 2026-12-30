using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Application.Features.TimeClocks;
using Shift.Application.Features.Timesheets;
using Shift.Domain.Entities;

namespace Shift.Application.Features.PayrollFiles;

// Dosyaya girecek kişiler ve güvenlik kapıları.
public partial class PayrollFileHandlers
{
    private const string Uncertain = "uncertain", Basis = "basis", Start = "start", Mismatch = "mismatch", End = "end";

    // Person: dosyaya yazılacak rakamlar. Issues: varsa bu kişiyle dosya verilmez. NoStart: giriş tarihi boş, hesap ay içinde açılmış.
    private record Entry(
        PayrollPerson Person, string? Position, bool Closed, bool NoStart, IReadOnlyList<(string Kind, string Text)> Issues,
        IReadOnlyList<DateOnly> UncertainDays, bool Active, DateOnly? EndDate, DateOnly? SuggestedEndDate, bool OtherBranch);

    // Kişiler, saatler ve çalışılan gün Puantaj Cetveli'nden: iki ekran ayrı rakam göstermez.
    private async Task<List<Entry>> LoadAsync(DateOnly month, Guid? branchId, CancellationToken ct)
    {
        var first = PayrollMonth.Of(month);
        var last = PayrollMonth.End(first);
        var sheet = await new TimesheetHandlers(db, currentUser, calculator).Handle(new TimesheetQuery(first, branchId, WholePerson: true), ct);
        var ids = sheet.People.Select(p => p.UserId).ToList();
        var (from, to) = PayrollDays.Window(first);
        var fromDt = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var toDt = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var monthTo = last.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var now = BusinessTime.Now();

        var users = await db.Users.Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, u.PayrollCode, u.PayrollBasis, u.WeeklyRestDay, u.EmploymentStartDate, u.EmploymentEndDate, u.DeactivatedAt, u.CreatedAt,
                // Ayrılmış: pasif ve daveti bekleyen değil.
                Left = !u.IsActive && (u.ErasedAt != null || u.DeactivatedAt != null || u.PasswordHash != "") })
            .ToDictionaryAsync(u => u.Id, ct);
        // Giriş tarihi boş kişinin bu ay sonuna kadar hiç izi var mı?
        var seen = (await db.TimeClocks.Where(t => ids.Contains(t.UserId) && t.CheckInTime < monthTo).Select(t => t.UserId)
                .Union(db.TimeOffRequests.Where(t => ids.Contains(t.UserId) && t.StartDate <= last).Select(t => t.UserId))
                .Union(db.Shifts.Where(s => s.UserId != null && ids.Contains(s.UserId.Value) && s.Status != ShiftStatus.Draft && s.StartTime < monthTo)
                    .Select(s => s.UserId!.Value))
                .ToListAsync(ct)).ToHashSet();
        var leaves = (await db.TimeOffRequests
                .Where(t => ids.Contains(t.UserId) && t.Status == TimeOffStatus.Approved && t.StartDate <= to && t.EndDate >= from)
                .Select(t => new { t.UserId, t.StartDate, t.EndDate, t.Type, t.DeductedDays }).ToListAsync(ct))
            .ToLookup(t => t.UserId, t => new LeaveDays(t.StartDate, t.EndDate, t.Type, t.DeductedDays));
        var shifts = (await db.Shifts
                .Where(s => s.UserId != null && ids.Contains(s.UserId.Value) && s.Status != ShiftStatus.Draft
                    && s.StartTime >= fromDt && s.StartTime < toDt && s.EndTime < now)
                .Select(s => new { s.UserId, s.StartTime }).ToListAsync(ct))
            .ToLookup(s => s.UserId!.Value, s => DateOnly.FromDateTime(s.StartTime));
        // Hesabın kullandığı bütün haftalar: ay sınırındaki komşu günler de kesin olmalı.
        var undecided = db.TimeClocks.Where(ClockPending.Undecided).Select(t => t.Id);
        var unsure = (await db.TimeClocks
                .Where(t => ids.Contains(t.UserId) && t.CheckInTime >= fromDt && t.CheckInTime < toDt
                    && (t.CheckOutTime == null || undecided.Contains(t.Id)))
                .Select(t => new { t.UserId, t.CheckInTime }).ToListAsync(ct))
            .ToLookup(t => t.UserId, t => DateOnly.FromDateTime(t.CheckInTime));
        var inMonth = await db.TimeClocks.Where(t => ids.Contains(t.UserId) && t.CheckInTime >= first.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) && t.CheckInTime < monthTo)
            .Select(t => new { t.UserId, t.BranchId }).Distinct().ToListAsync(ct);
        var clocked = inMonth.Select(t => t.UserId).ToHashSet();
        var elsewhere = branchId is { } own ? inMonth.Where(t => t.BranchId != own).Select(t => t.UserId).ToHashSet() : [];
        // Ayrılış günü tahmin edilmez; alana önerilecek gün için son kayıt ve izinler.
        var gone = users.Values.Where(u => u.Left).Select(u => u.Id).ToList();
        var lastClock = await db.TimeClocks.Where(t => gone.Contains(t.UserId))
            .GroupBy(t => t.UserId).Select(g => new { g.Key, At = g.Max(t => t.CheckInTime) })
            .ToDictionaryAsync(x => x.Key, x => DateOnly.FromDateTime(x.At), ct);
        var goneLeaves = (await db.TimeOffRequests.Where(t => gone.Contains(t.UserId) && t.Status == TimeOffStatus.Approved)
                .Select(t => new { t.UserId, t.StartDate, t.EndDate }).ToListAsync(ct))
            .ToLookup(t => t.UserId, t => (From: t.StartDate, To: t.EndDate));
        var money = (await db.PayItems.Where(i => ids.Contains(i.UserId) && i.Month == first).ToListAsync(ct)).ToLookup(i => i.UserId);

        var entries = new List<Entry>();
        foreach (var row in sheet.People)
        {
            var user = users[row.UserId];
            var created = DateOnly.FromDateTime(BusinessTime.FromUtc(user.CreatedAt));
            var endDate = user.Left ? user.EmploymentEndDate : null;
            // Aydan sonra işe giren, aydan önce ayrılan ya da tarihi yokken hesabı sonradan açılan kişi bu ayın
            // değildir. O ayda çalışma kaydı varsa düşmez: tarih yanlıştır, engel olur.
            if (!clocked.Contains(row.UserId) && (user.EmploymentStartDate > last || endDate < first)
                || user.EmploymentStartDate is null && created > last && !seen.Contains(row.UserId))
                continue;

            var worked = (await calculator.CalculateForUserAsync(row.UserId, from, to, ct)).Days;
            var days = PayrollDays.Calculate(new PayrollDaysInput(
                first, user.WeeklyRestDay, user.EmploymentStartDate, endDate,
                user.PayrollBasis, worked, leaves[row.UserId].ToList(), shifts[row.UserId].ToList()));

            var issues = new List<(string, string)>();
            var open = unsure[row.UserId].Distinct().Order().ToList();
            if (open.Count > 0)
                issues.Add((Uncertain, $"Çıkışı eksik ya da onay bekleyen kayıt var ({Dates(open)})."));
            var noEnd = user.Left && endDate is null;
            if (noEnd)
                issues.Add((End, "Ayrıldığı günü yaz."));
            // Ayrılış günü bilinmeden kaydı olmayan gün sayısı anlamsızdır.
            if (days.NeedsBasis && !noEnd)
                issues.Add((Basis, $"{days.BlankDays} günün kaydı yok: maaşlı mı, çalıştığı gün kadar mı seç."));
            if (days.WorkedOutside)
                issues.Add((Start, endDate is { } end && worked.Any(w => w.PaidMinutes > 0 && w.Day > end && w.Day <= last)
                    ? "Ayrıldığı günden sonra çalışma kaydı var. Ayrıldığı günü düzelt ya da kişiyi dosyadan çıkar."
                    : "İşe giriş tarihinden önce çalışma kaydı var. Tarihi Ekip'ten düzelt ya da kişiyi dosyadan çıkar."));
            else if (days.ActualDays != row.WorkedDays)
                issues.Add((Mismatch, $"Çalışılan gün Puantaj Cetveli ile tutmuyor (dosya {days.ActualDays}, cetvel {row.WorkedDays}). Puantajı kontrol et ya da kişiyi dosyadan çıkar."));

            entries.Add(new Entry(
                new PayrollPerson(row.UserId, row.FullName, user.PayrollCode, days,
                    row.TotalHours, row.NormalHours ?? 0, row.OvertimeHours ?? 0, PayTotals.Of(money[row.UserId])),
                row.PositionName, row.IsClosed,
                user.EmploymentStartDate is null && created >= first && created <= last, issues, open,
                !user.Left, endDate,
                user.Left ? Suggest(lastClock.TryGetValue(row.UserId, out var at) ? at : null, goneLeaves[row.UserId],
                    user.DeactivatedAt is { } off ? DateOnly.FromDateTime(BusinessTime.FromUtc(off)) : null, user.EmploymentStartDate) : null,
                elsewhere.Contains(row.UserId)));
        }
        return entries;
    }

    // Son giriş-çıkış günü; ardından gelen onaylı izin varsa bitişi (araya hafta sonu girebilir; pasifleştirme gününü geçmeden).
    private static DateOnly? Suggest(DateOnly? lastClock, IEnumerable<(DateOnly From, DateOnly To)> leaves, DateOnly? deactivated, DateOnly? start)
    {
        if (lastClock is not { } day) return null;
        var end = day;
        foreach (var leave in leaves.OrderBy(l => l.From))
            if (leave.From <= end.AddDays(3) && leave.To > end) end = leave.To;
        if (deactivated < end) end = deactivated > day ? deactivated.Value : day;
        return end < start ? null : end;
    }

    private static string Dates(IReadOnlyList<DateOnly> days)
        => string.Join(", ", days.Take(5).Select(d => DateText.Days(d, d))) + (days.Count > 5 ? "…" : "");

    private static bool Ended(DateOnly month) => PayrollMonth.End(month) < DateOnly.FromDateTime(BusinessTime.Now());

    // Dosyaya giren kişilere göre engeller ve uyarılar (iki yol için aynı). offWritten: çalışılmayan gün bir sütuna yazılıyor.
    private static (List<PayrollBlocker> Blockers, List<string> Warnings) Gate(DateOnly month, IReadOnlyList<Entry> included, bool offWritten)
    {
        var blockers = new List<PayrollBlocker>();
        var warnings = new List<string>();
        if (!Ended(month)) blockers.Add(new("Ay bitmeden dosya verilmez.", [], "month"));
        List<Entry> With(string kind) => included.Where(e => e.Issues.Any(i => i.Kind == kind)).ToList();
        List<Guid> Ids(List<Entry> entries) => entries.Select(e => e.Person.UserId).ToList();
        foreach (var e in With(End))
            blockers.Add(new($"{TurkishName.Genitive(e.Person.FullName)} ayrıldığı günü yaz.", [e.Person.UserId], End));
        if (With(Uncertain) is { Count: > 0 } unsure)
            blockers.Add(new($"{unsure.Count} kişinin saati kesin değil: "
                + string.Join(", ", unsure.Select(e => $"{e.Person.FullName} ({Dates(e.UncertainDays)})")) + ".", Ids(unsure), Uncertain));
        if (With(Basis) is { Count: > 0 } blank)
            blockers.Add(new($"{blank.Count} kişide kaydı olmayan gün var: nasıl sayılacağını seç.", Ids(blank), Basis));
        foreach (var e in included)
            foreach (var (kind, text) in e.Issues.Where(i => i.Kind is Start or Mismatch))
                blockers.Add(new($"{e.Person.FullName}: {text}", [e.Person.UserId], kind));

        warnings.AddRange(included.Where(e => e.NoStart)
            .Select(e => $"{TurkishName.Genitive(e.Person.FullName)} işe giriş tarihi yok, ay başından çalışmış sayıldı."));
        warnings.AddRange(included.Where(e => e.OtherBranch).Select(e =>
            $"{e.Person.FullName} başka şubede de çalıştı; saatleri bütün şubeleri kapsar. İki dosyaya birden yazma."));
        if (!offWritten)
            warnings.AddRange(included.Where(e => e.Person.Days.OffDays > 0)
                .Select(e => $"{TurkishName.Genitive(e.Person.FullName)} {e.Person.Days.OffDays} günü hiçbir sütuna yazılmadı: o günler kaydı yok."));
        warnings.AddRange(included.SelectMany(e => e.Person.Days.Warnings.Select(w => (w, e.Person.FullName)))
            .GroupBy(x => x.w, x => x.FullName).Select(g => $"{g.Key} ({string.Join(", ", g)})"));
        return (blockers, warnings);
    }

    private static PayrollSummary Summary(PayrollPerson p)
        => new(p.Days.WorkedDays, p.Days.AnnualDays + p.Days.SickDays + p.Days.UnpaidDays + p.Days.ExcuseDays, p.Days.AbsentDays, p.OvertimeHours);
}
