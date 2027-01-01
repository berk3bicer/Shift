using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Features.TimeClocks;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Xlsx;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Timesheets;

// Günlük puantaj cetveli. Para dönmez.
// Hangi saatler: şube seçiliyse yalnız o şubeninkiler, seçili değilse bakanın yetkili olduğu şubelerinkiler
// (sahipte hepsi). Başka şubenin saati, günü ve açık kaydı hiç dönmez. WholePerson yalnız bordro dosyası
// içindir (Pay ister): kişi şubeye göre süzülür, saati süzülmez. Dışarıdan verilemez.
public record TimesheetQuery(DateOnly Month, Guid? BranchId = null, bool WholePerson = false) : IRequest<TimesheetDto>;
public record ExportTimesheetQuery(DateOnly Month, Guid? BranchId = null) : IRequest<TimesheetFile>;
public record TimesheetFile(byte[] Content, string FileName);

public record SendTimesheetsCommand(DateOnly Month, IReadOnlyList<Guid>? UserIds = null) : IRequest<SendTimesheetsResult>;
public record SendTimesheetsResult(int Sent, IReadOnlyList<SkippedTimesheet> Skipped);
public record SkippedTimesheet(string Name, string Reason);
public record RespondTimesheetCommand(Guid Id, bool Approve, string? Note = null, DateOnly? Day = null) : IRequest;

public enum HolidayKind { None = 0, Half = 1, Full = 2 }
// İlk dördü gün hücresinde de durur; ötekiler yalnız listelerde.
public enum TimesheetFlag { None = 0, MissingOut = 1, Pending = 2, Absent = 3, Disputed = 4, LeaveClash = 5, MissedShift = 6, Unplanned = 7 }

public record TimesheetDto(
    DateOnly Month, DateOnly From, DateOnly To, string BusinessName, string? BranchName,
    IReadOnlyList<TimesheetDay> Days, IReadOnlyList<TimesheetPerson> People,
    // Draft: çıktının neden kesin olmadığı; boşsa ay bitmiş ve açık kayıt kalmamıştır. Ekran, baskı ve Excel aynı cümleyi yazar.
    string? Draft, IReadOnlyList<TimesheetOpen> Open, string PreparedBy, DateTime PreparedAt,
    // Hangi şubelerin saatleri; işletmenin tek şubesi varsa boş. Notices: çıktıyı taslak yapmayan, bakılması iyi olan günler.
    string? ScopeNote, IReadOnlyList<TimesheetOpen> Notices,
    // İzin türünü görme yetkisi yoksa (ya da pilotta rapor) hücrede yalnız "izinli" yazar.
    bool SeesLeaveType, bool SeesSick);
// Kapanması gereken tek iş: çıkışsız ya da karar bekleyen kayıt, çalışanın itirazı. Date boşsa itiraz ayın geneline.
public record TimesheetOpen(Guid UserId, string FullName, DateOnly? Date, TimesheetFlag Flag, DateTime? CheckIn, DateTime? CheckOut, Guid? BranchId);
// Görünen saatler birden çok şubeden geliyorsa payları.
public record TimesheetBranchHours(string Name, decimal Hours);
public record TimesheetDay(DateOnly Date, DayOfWeek DayOfWeek, HolidayKind Holiday);
public record TimesheetCell(
    DateOnly Date, int Minutes, int BreakMinutes, DateTime? FirstIn, DateTime? LastOut, TimeOffType? Leave, TimesheetFlag Flag, decimal Hours,
    bool Away);   // izinli ama türü bakana kapalı
public record TimesheetPerson(
    Guid UserId, string FullName, string? PositionName, IReadOnlyList<TimesheetCell> Cells,
    // Normal ve fazla mesai kişinin bütün haftasından bulunur; saatlerin bir kısmı kapsam dışındaysa boştur.
    int WorkedDays, decimal TotalHours, decimal? NormalHours, decimal? OvertimeHours, int HolidayDays,
    int AnnualLeaveDays, int SickDays, int UnpaidDays, int ExcuseDays, int AwayDays, int AbsentDays,
    bool IsClosed, TimesheetApprovalDto Approval, bool CanSend,
    // Kişi pusulasının kâğıt bilgileri.
    DateOnly? EmploymentStartDate, DateOnly? EmploymentEndDate, string? PayrollCode, DayOfWeek? WeeklyRestDay,
    IReadOnlyList<string> BranchNames, IReadOnlyList<TimesheetBranchHours> BranchHours);

public class TimesheetQueryValidator : AbstractValidator<TimesheetQuery>
{
    public TimesheetQueryValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class ExportTimesheetValidator : AbstractValidator<ExportTimesheetQuery>
{
    public ExportTimesheetValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class SendTimesheetsValidator : AbstractValidator<SendTimesheetsCommand>
{
    public SendTimesheetsValidator()
        => RuleFor(x => x.Month).Must(m => PayrollMonth.Valid(m) && PayrollMonth.End(m) < DateOnly.FromDateTime(BusinessTime.Now()))
            .WithMessage("Cetvel yalnız biten ay için gönderilir.");
}

public class RespondTimesheetValidator : AbstractValidator<RespondTimesheetCommand>
{
    public RespondTimesheetValidator()
    {
        RuleFor(x => x.Note).NotEmpty().When(x => !x.Approve).WithMessage("Neyin yanlış olduğunu yaz.");
        RuleFor(x => x.Note).MaximumLength(500).WithMessage("Not en çok 500 karakter olabilir.");
    }
}

public class TimesheetHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, IOvertimeCalculator calculator) :
    IRequestHandler<TimesheetQuery, TimesheetDto>, IRequestHandler<ExportTimesheetQuery, TimesheetFile>,
    IRequestHandler<SendTimesheetsCommand, SendTimesheetsResult>, IRequestHandler<RespondTimesheetCommand>
{
    private Guid Me => currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    public async Task<TimesheetDto> Handle(TimesheetQuery q, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var from = PayrollMonth.Of(q.Month);
        var to = PayrollMonth.End(from);
        var fromDt = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var toDt = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var now = BusinessTime.Now();
        var today = DateOnly.FromDateTime(now);

        var visible = scope.PayUserIds(db);
        var users = db.Users.Where(u => visible.Contains(u.Id));
        bool Within(Guid branchId) => q.WholePerson || (q.BranchId is { } only ? branchId == only : scope.HasBranch(branchId));
        var seesType = q.WholePerson || scope.Can(Permission.TimeOff | Permission.Pay);
        var seesSick = seesType && !PilotMode.Enabled;
        bool Shown(TimeOffType type) => type == TimeOffType.Sick ? seesSick : seesType;
        var canFix = scope.Can(Permission.ClockFix);
        if (q.BranchId is { } branch)
            users = users.Where(u => db.UserBranches.Any(ub => ub.UserId == u.Id && ub.BranchId == branch)
                || db.TimeClocks.Any(t => t.UserId == u.Id && t.BranchId == branch && t.CheckInTime >= fromDt && t.CheckInTime < toDt));
        var people = await users.OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Select(u => new
            {
                u.Id, u.FullName, u.IsActive, Position = u.Position != null ? u.Position.Name : null,
                Left = !u.IsActive && (u.PasswordHash != string.Empty || u.ErasedAt != null || u.DeactivatedAt != null),
                u.EmploymentStartDate, u.EmploymentEndDate, u.PayrollCode, u.WeeklyRestDay,
                NotStaff = db.UserRoles.Any(x => x.UserId == u.Id && (x.Role.Type == RoleType.Owner || x.Role.Type == RoleType.Supplier))
            })
            .ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();

        var branchNames = (await db.UserBranches.Where(ub => ids.Contains(ub.UserId))
                .Select(ub => new { ub.UserId, ub.BranchId, ub.Branch.Name }).ToListAsync(ct))
            .Where(x => scope.HasBranch(x.BranchId))
            .ToLookup(x => x.UserId, x => x.Name);
        var allBranches = await db.Branches.ToDictionaryAsync(b => b.Id, b => b.Name, ct);
        var undecided = db.TimeClocks.Where(ClockPending.Undecided).Select(t => t.Id);
        var clocks = (await db.TimeClocks
                .Where(t => ids.Contains(t.UserId) && t.CheckInTime >= fromDt && t.CheckInTime < toDt)
                .Select(t => new
                {
                    t.UserId, t.BranchId, t.CheckInTime, t.CheckOutTime, t.ShiftId,
                    Pending = undecided.Contains(t.Id)
                })
                .ToListAsync(ct)).ToLookup(t => t.UserId);
        var shifts = (await db.Shifts
                .Where(s => s.UserId != null && ids.Contains(s.UserId.Value) && s.Status != ShiftStatus.Draft
                    && s.StartTime >= fromDt && s.StartTime < toDt)
                .Select(s => new { s.Id, s.UserId, s.BranchId, s.StartTime, s.EndTime }).ToListAsync(ct))
            .ToLookup(s => s.UserId!.Value);
        var leaves = (await db.TimeOffRequests
                .Where(t => ids.Contains(t.UserId) && t.Status == TimeOffStatus.Approved && t.StartDate <= to && t.EndDate >= from)
                .Select(t => new { t.UserId, t.StartDate, t.EndDate, t.Type }).ToListAsync(ct))
            .ToLookup(t => t.UserId);
        var records = (await db.OvertimeRecords
                .Where(o => ids.Contains(o.UserId) && o.IsLocked && o.PeriodStart <= to && o.PeriodEnd >= from).ToListAsync(ct))
            .ToLookup(o => o.UserId);
        var approvals = (await db.TimesheetApprovals.Where(a => ids.Contains(a.UserId) && a.Month == from).ToListAsync(ct))
            .GroupBy(a => a.UserId).ToDictionary(g => g.Key, g => g.MaxBy(a => a.SentAt));

        var days = Enumerable.Range(0, to.Day).Select(i => from.AddDays(i)).ToList();
        var sendsTo = canFix && to < today
            ? (await scope.SubordinateIds(db).ToListAsync(ct)).ToHashSet()
            : [];

        var rows = new List<TimesheetPerson>();
        var open = new List<TimesheetOpen>();
        var notices = new List<TimesheetOpen>();
        var stillIn = false;
        foreach (var p in people)
        {
            var all = clocks[p.Id].ToList();
            var mine = all.Where(c => Within(c.BranchId)).ToList();
            var partial = mine.Count < all.Count;
            // Ayrılmış kişi ve sahip yalnız o ay kaydı varsa cetvele girer.
            if (mine.Count == 0 && (partial || !records[p.Id].Any())
                && (p.Left || p.NotStaff)) continue;

            var summary = await calculator.CalculateForUserAsync(p.Id, from, to, ct);
            var entries = summary.Entries.Where(e => Within(e.BranchId)).ToList();
            var total = partial ? WorkedDays.Total(entries) : summary.TotalHours;
            var workedDays = partial ? WorkedDays.Of(entries, total) : summary.Days;
            var worked = workedDays.ToDictionary(d => d.Day);
            // Vardiya karşılandı mı: kayıt ona bağlı ya da saatleri kesişiyor (hangi şubede olursa olsun).
            var ends = shifts[p.Id].ToDictionary(s => s.Id, s => s.EndTime);
            var missed = shifts[p.Id].Where(s => s.EndTime < now && !all.Any(c => c.ShiftId == s.Id
                || (c.CheckInTime < s.EndTime && TimesheetApprovals.CoversUntil(c.CheckInTime, c.CheckOutTime,
                    c.ShiftId is { } sid && ends.TryGetValue(sid, out var end) ? end : null, now) > s.StartTime))).ToList();
            var cells = days.Select(day =>
            {
                var clocked = mine.Where(c => DateOnly.FromDateTime(c.CheckInTime) == day).ToList();
                worked.TryGetValue(day, out var w);
                var leave = leaves[p.Id].FirstOrDefault(l => l.StartDate <= day && l.EndDate >= day);
                var flag = clocked.Any(c => c.CheckOutTime == null && TimesheetApprovals.OutMissing(c.CheckInTime, now)) ? TimesheetFlag.MissingOut
                    : clocked.Any(c => c.Pending) ? TimesheetFlag.Pending
                    : clocked.Count == 0 && leave is null && day < today
                        && missed.Any(s => Within(s.BranchId) && DateOnly.FromDateTime(s.StartTime) == day) ? TimesheetFlag.Absent
                    : TimesheetFlag.None;
                if (clocked.Count > 0 && leave is not null)
                    notices.Add(new(p.Id, p.FullName, day, TimesheetFlag.LeaveClash, clocked.Min(c => c.CheckInTime), clocked.Max(c => c.CheckOutTime), clocked[0].BranchId));
                // Vardiyasız günde giriş: yalnız o ay vardiyası yazılan kişide işaretlenir (çizelge kullanmayanda her gün çıkmasın).
                if (clocked.Count > 0 && leave is null && day < today && shifts[p.Id].Any() && clocked.All(c => c.ShiftId is null)
                    && !shifts[p.Id].Any(s => DateOnly.FromDateTime(s.StartTime) == day))
                    notices.Add(new(p.Id, p.FullName, day, TimesheetFlag.Unplanned, clocked.Min(c => c.CheckInTime), clocked.Max(c => c.CheckOutTime), clocked[0].BranchId));
                if (clocked.Count > 0 && leave is null && day < today)
                    notices.AddRange(missed.Where(s => Within(s.BranchId) && DateOnly.FromDateTime(s.StartTime) == day)
                        .Select(s => new TimesheetOpen(p.Id, p.FullName, day, TimesheetFlag.MissedShift, s.StartTime, s.EndTime, s.BranchId)));
                var type = leave is { } l1 && Shown(l1.Type) ? l1.Type : (TimeOffType?)null;
                return new TimesheetCell(day, w?.PaidMinutes ?? 0, w?.BreakMinutes ?? 0,
                    clocked.Count == 0 ? null : clocked.Min(c => c.CheckInTime), clocked.Max(c => c.CheckOutTime), type, flag, w?.Hours ?? 0,
                    leave is not null && type is null);
            }).ToList();

            var frozen = partial ? null : records[p.Id].FirstOrDefault(o => o.PeriodStart == from && o.PeriodEnd == to);
            var approval = TimesheetApprovals.State(approvals.GetValueOrDefault(p.Id), summary);
            // Çalışan ayın tamamını onaylar: her şubesini göremeyen yönetici gönderemez, itirazının notunu da yalnız kendi gününde okur.
            var hidden = all.Any(c => !scope.HasBranch(c.BranchId));
            var disputed = approval.State == TimesheetState.Disputed;
            var hereToo = approval.DisputedDay is { } dd && mine.Any(c => DateOnly.FromDateTime(c.CheckInTime) == dd);
            if (p.Id != scope.UserId && (!canFix || (hidden && !hereToo))) approval = approval with { Note = null };
            var blocked = all.Any(c => c.CheckOutTime == null || c.Pending);
            if (disputed && (!partial || hereToo || approval.DisputedDay is null))
                open.Add(new(p.Id, p.FullName, approval.DisputedDay, TimesheetFlag.Disputed, null, null,
                    mine.FirstOrDefault(c => approval.DisputedDay is null || DateOnly.FromDateTime(c.CheckInTime) == approval.DisputedDay)?.BranchId));
            stillIn |= mine.Any(c => c.CheckOutTime == null);
            foreach (var c in mine.OrderBy(c => c.CheckInTime))
            {
                var missing = c.CheckOutTime == null && TimesheetApprovals.OutMissing(c.CheckInTime, now);
                if (!missing && !c.Pending) continue;
                open.Add(new(p.Id, p.FullName, DateOnly.FromDateTime(c.CheckInTime), missing ? TimesheetFlag.MissingOut : TimesheetFlag.Pending,
                    c.CheckInTime, c.CheckOutTime, c.BranchId));
            }
            int Leave(TimeOffType type) => cells.Count(c => c.Leave == type);
            rows.Add(new TimesheetPerson(p.Id, p.FullName, p.Position, cells,
                workedDays.Count,
                frozen?.TotalHours ?? total, partial ? null : frozen?.NormalHours ?? summary.NormalHours, partial ? null : frozen?.OvertimeHours ?? summary.OvertimeHours,
                workedDays.Count(PayrollDays.WorkedOnHoliday),
                Leave(TimeOffType.AnnualPaid), Leave(TimeOffType.Sick), Leave(TimeOffType.Unpaid), Leave(TimeOffType.Excuse),
                cells.Count(c => c.Away), cells.Count(c => c.Flag == TimesheetFlag.Absent),
                records[p.Id].Any(), approval,
                sendsTo.Contains(p.Id) && p.Id != scope.UserId && p.IsActive && summary.Days.Count > 0 && !blocked && !hidden
                    && approval.State is not (TimesheetState.Waiting or TimesheetState.Approved),
                p.EmploymentStartDate, p.EmploymentEndDate, p.PayrollCode, p.WeeklyRestDay,
                branchNames[p.Id].Order(StringComparer.Create(System.Globalization.CultureInfo.GetCultureInfo("tr-TR"), false)).ToList(),
                BranchHours(entries, total, allBranches)));
        }

        var viewer = await db.Users.Where(u => u.Id == scope.UserId).Select(u => new { u.TenantId, u.FullName }).FirstAsync(ct);
        var business = await db.Tenants.Where(t => t.Id == viewer.TenantId).Select(t => t.Name).FirstOrDefaultAsync(ct) ?? "";
        var branchName = q.BranchId is { } b ? await db.Branches.Where(x => x.Id == b).Select(x => x.Name).FirstOrDefaultAsync(ct) : null;
        var disputes = open.Count(o => o.Flag == TimesheetFlag.Disputed);
        var waiting = open.Count == 0 ? null : string.Join(", ", new[]
        {
            open.Count > disputes ? $"{open.Count - disputes} açık kayıt var" : null,
            disputes > 0 ? $"{disputes} itiraz var" : null
        }.OfType<string>());
        var scopeNote = allBranches.Count < 2 ? null
            : q.WholePerson || (q.BranchId is null && scope.IsOwner) ? "Saatler kişinin bütün şubelerdeki toplamıdır."
            : $"Yalnız {branchName ?? string.Join(", ", allBranches.Where(x => scope.HasBranch(x.Key)).Select(x => x.Value).Order())} saatleri."
                + (rows.Any(r => r.OvertimeHours is null) ? " Başka şubede de çalışanın fazla mesaisi burada hesaplanmaz." : "");
        var draft = to >= today ? $"Taslak: ay sürüyor{(waiting is null ? "" : $", {waiting}")}"
            : waiting is not null ? $"Taslak: {waiting}"
            : stillIn ? "Taslak: çıkış yapmamış kişi var" : null;
        return new TimesheetDto(from, from, to, business, branchName,
            days.Select(d => new TimesheetDay(d, d.DayOfWeek, HolidayCalendar.StartsAt(d) is not { } start ? HolidayKind.None
                : start == TimeOnly.MinValue ? HolidayKind.Full : HolidayKind.Half)).ToList(),
            rows, draft, open, viewer.FullName, now, scopeNote, notices, seesType, seesSick);
    }

    // Tek şubede çalışanda boş döner. Paylar toplam saate birebir eşittir (yuvarlama farkı son şubede).
    private static IReadOnlyList<TimesheetBranchHours> BranchHours(
        IReadOnlyList<WorkedEntry> entries, decimal total, IReadOnlyDictionary<Guid, string> names)
    {
        var parts = entries
            .Where(e => e.Minutes > 0)   // reddedilen kayıt sıfır süreyle durur, pay sayılmaz
            .GroupBy(e => e.BranchId)
            .OrderByDescending(g => g.Sum(e => e.Minutes))
            .Select(g => (g.Key, Hours: Math.Round((decimal)g.Sum(e => e.Minutes) / 60m, 2, MidpointRounding.AwayFromZero)))
            .ToList();
        if (parts.Count < 2) return [];
        parts[^1] = parts[^1] with { Hours = total - parts.Take(parts.Count - 1).Sum(p => p.Hours) };
        return parts.Select(p => new TimesheetBranchHours(names.GetValueOrDefault(p.Key, "Şube"), p.Hours)).ToList();
    }

    public async Task<TimesheetFile> Handle(ExportTimesheetQuery q, CancellationToken ct)
    {
        var sheet = await Handle(new TimesheetQuery(q.Month, q.BranchId), ct);
        return new TimesheetFile(Workbook(sheet), $"puantaj_{sheet.From:yyyy-MM}{(sheet.Draft is null ? "" : "_taslak")}.xlsx");
    }

    private static byte[] Workbook(TimesheetDto t)
    {
        static XlsxCell Head(string s) => new(s, XlsxStyle.Header);
        static XlsxCell Num(decimal n) => new(n, XlsxStyle.Number);
        static XlsxCell Count(int n) => new(n == 0 ? null : n, XlsxStyle.Count);   // sıfır yazmak tabloyu doldurur
        static bool IsShaded(TimesheetDay d) => d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday || d.Holiday != HolidayKind.None;
        var title = new List<IReadOnlyList<XlsxCell>>
        {
            new XlsxCell[] { new(t.BranchName is null ? t.BusinessName : $"{t.BusinessName} · {t.BranchName}", XlsxStyle.Title) },
            new XlsxCell[] { new($"Puantaj · {DateText.Month(t.Month)}", XlsxStyle.Title) },
            new XlsxCell[] { new(t.Draft is null ? "Açık kayıt yok" : $"{t.Draft}. Kesin sayma.", XlsxStyle.Title) },
            new XlsxCell[] { new($"{t.PreparedBy} hazırladı, {t.PreparedAt:dd.MM.yyyy HH:mm}.{(t.ScopeNote is null ? "" : $" {t.ScopeNote}")}") }
        };
        // Türü bakana kapalı izinler tek sütunda toplanır; sıfır sanılmasın diye tür sütunu hiç açılmaz.
        var away = !t.SeesLeaveType || t.People.Any(p => p.AwayDays > 0);
        var totals = new[] { "Çalışılan gün", "Toplam saat", "Normal", "Fazla mesai", "Resmi tatil" }
            .Concat(t.SeesLeaveType ? ["Yıllık izin"] : []).Concat(t.SeesSick ? ["Rapor"] : []).Concat(t.SeesLeaveType ? ["Ücretsiz", "Mazeret"] : [])
            .Concat(away ? ["İzinli"] : []).Append("Gelmedi").ToArray();
        XlsxCell[] Totals(TimesheetPerson p) =>
        [
            Count(p.WorkedDays), new(p.TotalHours, XlsxStyle.Total), new(p.NormalHours, XlsxStyle.Number), new(p.OvertimeHours is 0m ? null : p.OvertimeHours, XlsxStyle.Number), Count(p.HolidayDays),
            .. t.SeesLeaveType ? [Count(p.AnnualLeaveDays)] : Array.Empty<XlsxCell>(), .. t.SeesSick ? [Count(p.SickDays)] : Array.Empty<XlsxCell>(),
            .. t.SeesLeaveType ? [Count(p.UnpaidDays), Count(p.ExcuseDays)] : Array.Empty<XlsxCell>(), .. away ? [Count(p.AwayDays)] : Array.Empty<XlsxCell>(), Count(p.AbsentDays)
        ];
        static XlsxCell Cell(TimesheetCell c, bool shaded)
        {
            if (c.Flag == TimesheetFlag.Pending)
                return c.Minutes > 0 ? new(c.Hours, XlsxStyle.NumberPending) : new("?", XlsxStyle.MarkPending);
            if (c.Flag == TimesheetFlag.MissingOut) return new("?", XlsxStyle.MarkPending);
            if (c.Minutes > 0)
                return new(c.Hours, shaded ? XlsxStyle.NumberShaded : XlsxStyle.Number);
            var mark = c.Leave switch
            {
                TimeOffType.AnnualPaid => "Yİ",
                TimeOffType.Unpaid => "Üİ",
                TimeOffType.Sick => "R",
                TimeOffType.Excuse => "M",
                _ => c.Away ? "İ" : c.Flag == TimesheetFlag.Absent ? "D" : null
            };
            return new(mark, shaded ? XlsxStyle.MarkShaded : XlsxStyle.Mark);
        }

        var grid = new List<IReadOnlyList<XlsxCell>>(title)
        {
            new[] { Head("Ad Soyad") }.Concat(t.Days.Select(d => Head($"{d.Date.Day}\n{DateText.Weekday(d.Date)}"))).Concat(totals.Select(Head)).Append(Head("İmza")).ToList()
        };
        grid.AddRange(t.People.Select(p => new[] { new XlsxCell(p.FullName, XlsxStyle.Name) }
            .Concat(p.Cells.Select((c, i) => Cell(c, IsShaded(t.Days[i])))).Concat(Totals(p)).Append(new XlsxCell(null, XlsxStyle.Name)).ToList()));
        grid.Add([]);
        grid.Add([new("Günlük hücreler ondalık saattir (8,50 = 8 saat 30 dakika). Kaydedilen molalar düşülür; otomatik mola yalnız Ayarlar'da açıksa düşülür. İzin ve rapor sütunları takvim günüdür; izin bakiyesinden düşen gün farklı olabilir.")]);
        grid.Add([new($"{(t.SeesLeaveType ? "Yİ: yıllık izin, Üİ: ücretsiz izin, M: mazeret, " : "")}{(t.SeesSick ? "R: rapor, " : "")}{(away ? "İ: izinli, " : "")}D: vardiyası vardı, gelmedi, *: onay bekleyen kayıt var, ?: çıkışı eksik ya da onaysız. Koyu sütunlar hafta sonu ve resmi tatil.")]);

        var tr = System.Globalization.CultureInfo.GetCultureInfo("tr-TR");
        var split = t.People.Any(p => p.BranchHours.Count > 0);
        var ended = t.To < DateOnly.FromDateTime(t.PreparedAt);
        string? Status(TimesheetPerson p) => t.Open.Count(o => o.UserId == p.UserId && o.Flag != TimesheetFlag.Disputed) is > 0 and var n ? $"{n} açık kayıt"
            : !ended || p.WorkedDays == 0 ? null
            : p.Approval.State switch
            {
                TimesheetState.Approved => "Çalışan onayladı",
                TimesheetState.Waiting => "Çalışanın yanıtı bekleniyor",
                TimesheetState.Disputed => "Çalışan itiraz etti",
                TimesheetState.Outdated => "Saatler onaydan sonra değişti",
                _ => "Onaya gönderilmedi"
            };
        var summary = new List<IReadOnlyList<XlsxCell>>(title)
        {
            new[] { Head("Ad Soyad"), Head("Pozisyon") }.Concat(totals.Select(Head)).Append(Head("Durum")).Concat(split ? [Head("Şubelere göre saat")] : []).ToList()
        };
        summary.AddRange(t.People.Select(p => new[] { new XlsxCell(p.FullName, XlsxStyle.Name), new XlsxCell(p.PositionName, XlsxStyle.Name) }.Concat(Totals(p))
            .Append(new XlsxCell(Status(p), XlsxStyle.Name))
            .Concat(split ? [new XlsxCell(string.Join(", ", p.BranchHours.Select(b => $"{b.Name} {b.Hours.ToString("0.00", tr)}")), XlsxStyle.Name)] : []).ToList()));

        var sheets = new List<XlsxSheet>
        {
            new("Puantaj", grid, new[] { 24d }.Concat(t.Days.Select(_ => 5.8)).Concat(totals.Select(_ => 10d)).Append(16d).ToList(), title.Count + 1),
            new("Özet", summary, new[] { 24d, 16d }.Concat(totals.Select(_ => 13d)).Append(30d).Concat(split ? [36d] : []).ToList(), title.Count + 1)
        };
        if (t.Open.Count + t.Notices.Count > 0)
        {
            var list = new List<IReadOnlyList<XlsxCell>>(title) { new[] { Head("Ad Soyad"), Head("Tarih"), Head("Giriş"), Head("Çıkış"), Head("Ne yapılmalı") } };
            list.AddRange(t.Open.Concat(t.Notices).Select(o => new XlsxCell[]
            {
                new(o.FullName, XlsxStyle.Name), new(o.Date?.ToString("dd.MM.yyyy", tr) ?? "Ayın geneli", XlsxStyle.Mark),
                new(o.CheckIn?.ToString("HH:mm", tr), XlsxStyle.Mark), new(o.CheckOut?.ToString("HH:mm", tr), XlsxStyle.Mark),
                new(o.Flag switch
                {
                    TimesheetFlag.MissingOut => "Çıkış saati girilmeli",
                    TimesheetFlag.Disputed => "Çalışan itiraz etti, saatlere bakılmalı",
                    TimesheetFlag.LeaveClash => "İzinli görünüyor ama giriş yapmış",
                    TimesheetFlag.MissedShift => "Bu saatlerdeki vardiyasında giriş yok",
                    TimesheetFlag.Unplanned => "O gün vardiyası yoktu, giriş yapmış",
                    _ => "Yönetici kararı bekliyor"
                }, XlsxStyle.Name)
            }));
            sheets.Add(new("Açık kayıtlar", list, [24d, 13d, 10d, 10d, 38d], title.Count + 1));
        }
        return XlsxBuilder.Build(sheets);
    }

    public async Task<SendTimesheetsResult> Handle(SendTimesheetsCommand r, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var month = PayrollMonth.Of(r.Month);
        var fromDt = month.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var toDt = month.AddMonths(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var everyone = r.UserIds is null;   // boş liste herkes demek değildir
        var allowed = scope.SubordinateIds(db);
        var chosen = r.UserIds ?? [];
        var people = await db.Users
            .Where(u => everyone ? allowed.Contains(u.Id) && u.Id != scope.UserId && u.IsActive : chosen.Contains(u.Id))
            .OrderBy(u => u.FullName).Select(u => new { u.Id, u.FullName, u.IsActive }).ToListAsync(ct);

        var sent = 0;
        var skipped = new List<SkippedTimesheet>();
        foreach (var p in people)
        {
            void Skip(string reason) => skipped.Add(new(p.FullName, reason));
            if (p.Id == scope.UserId) { Skip("Kendine cetvel gönderemezsin."); continue; }
            if (!p.IsActive) { Skip("Pasif kişiye gönderilmez."); continue; }
            var undecided = db.TimeClocks.Where(ClockPending.Undecided).Select(t => t.Id);
            var clocks = await db.TimeClocks
                .Where(t => t.UserId == p.Id && t.CheckInTime >= fromDt && t.CheckInTime < toDt)
                .Select(t => new
                {
                    t.CheckInTime, t.BranchId, Open = t.CheckOutTime == null,
                    Pending = undecided.Contains(t.Id)
                })
                .ToListAsync(ct);
            if (clocks.Count == 0) { if (!everyone) Skip("Bu ay kaydı yok."); continue; }

            // Çalışan ayın tamamını onaylar; gönderen de tamamını görebilmeli.
            if (clocks.Any(c => !scope.HasBranch(c.BranchId))) { Skip("Senin olmadığın bir şubede de çalışmış. İşletme sahibi gönderir."); continue; }

            var summary = await calculator.CalculateForUserAsync(p.Id, month, PayrollMonth.End(month), ct);
            var latest = await db.TimesheetApprovals.Where(a => a.UserId == p.Id && a.Month == month)
                .OrderByDescending(a => a.SentAt).FirstOrDefaultAsync(ct);
            // Toplu gönderimde onaylanan ve yanıt beklenen tekrar rahatsız edilmez.
            if (everyone && TimesheetApprovals.State(latest, summary).State is TimesheetState.Waiting or TimesheetState.Approved) continue;
            string Days(IEnumerable<DateTime> list) => string.Join(", ", list.Order().Select(d => d.ToString("dd.MM")).Distinct());
            if (clocks.Any(c => c.Open)) { Skip($"Çıkışı girilmemiş kayıt var ({Days(clocks.Where(c => c.Open).Select(c => c.CheckInTime))})."); continue; }
            if (clocks.Any(c => c.Pending)) { Skip($"Onay bekleyen giriş-çıkış ya da mola var ({Days(clocks.Where(c => c.Pending).Select(c => c.CheckInTime))})."); continue; }

            var approval = new TimesheetApproval
            {
                UserId = p.Id, Month = month, SentAt = DateTime.UtcNow, SentByUserId = scope.UserId,
                Fingerprint = TimesheetApprovals.Fingerprint(summary), TotalHours = summary.TotalHours
            };
            db.TimesheetApprovals.Add(approval);
            Notifier.Add(db, p.Id, NotificationType.TimesheetSent, $"{DateText.Month(month)} saatlerin hazır. Kontrol edip onayla.", approval.Id);
            sent++;
        }
        await db.SaveChangesAsync(ct);
        return new(sent, skipped);
    }

    public async Task Handle(RespondTimesheetCommand r, CancellationToken ct)
    {
        var me = Me;
        var approval = await db.TimesheetApprovals.FirstOrDefaultAsync(a => a.Id == r.Id, ct)
            ?? throw new KeyNotFoundException("Cetvel bulunamadı.");
        if (approval.UserId != me) throw new ForbiddenAccessException("Yalnızca kendi saatlerini yanıtlayabilirsin.");
        if (approval.Status != TimesheetStatus.Waiting) throw new InvalidOperationException("Bu cetveli zaten yanıtladın.");
        if (await db.TimesheetApprovals.AnyAsync(a => a.UserId == me && a.Month == approval.Month && a.SentAt > approval.SentAt, ct))
            throw new InvalidOperationException("Daha yeni bir cetvel gönderildi. Onu yanıtla.");
        if (r.Day is { } day && PayrollMonth.Of(day) != approval.Month)
            throw new InvalidOperationException("İtiraz günü cetvelin ayı içinde olmalı.");

        if (r.Approve)
        {
            var summary = await calculator.CalculateForUserAsync(me, approval.Month, PayrollMonth.End(approval.Month), ct);
            if (!TimesheetApprovals.Matches(approval.Fingerprint, summary))
                throw new InvalidOperationException("Saatlerin değişti. Yöneticin yeniden gönderecek.");
        }
        approval.Status = r.Approve ? TimesheetStatus.Approved : TimesheetStatus.Disputed;
        approval.RespondedAt = approval.UpdatedAt = DateTime.UtcNow;
        approval.Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
        approval.DisputedDay = r.Approve ? null : r.Day;

        if (!r.Approve)
        {
            var name = await db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync(ct);
            var branches = await db.UserBranches.Where(ub => ub.UserId == me).Select(ub => ub.BranchId).ToListAsync(ct);
            var about = approval.DisputedDay is { } d ? $"{DateText.Days(d, d)} günü" : $"{DateText.Month(approval.Month)} saatleri";
            // Çalışanın yazdığı not bildirime girmez (telefon bildirimi işletme dışından geçer); cetvelde okunur.
            await Notifier.AddToApproversAsync(db, branches, [me], Permission.ClockFix, NotificationType.TimesheetDisputed,
                $"{name}, {about} için itiraz etti. Notu Puantaj Cetveli'nde.", approval.Id, ct);
        }
        await db.SaveChangesAsync(ct);
    }
}
