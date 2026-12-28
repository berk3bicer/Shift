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
public record TimesheetQuery(DateOnly Month, Guid? BranchId = null) : IRequest<TimesheetDto>;
public record ExportTimesheetQuery(DateOnly Month, Guid? BranchId = null) : IRequest<TimesheetFile>;
public record TimesheetFile(byte[] Content, string FileName);

public record SendTimesheetsCommand(DateOnly Month, IReadOnlyList<Guid>? UserIds = null) : IRequest<SendTimesheetsResult>;
public record SendTimesheetsResult(int Sent, IReadOnlyList<SkippedTimesheet> Skipped);
public record SkippedTimesheet(string Name, string Reason);
public record RespondTimesheetCommand(Guid Id, bool Approve, string? Note = null, DateOnly? Day = null) : IRequest;

public enum HolidayKind { None = 0, Half = 1, Full = 2 }
public enum TimesheetFlag { None = 0, MissingOut = 1, Pending = 2, Absent = 3 }

public record TimesheetDto(
    DateOnly Month, DateOnly From, DateOnly To, string BusinessName, string? BranchName,
    IReadOnlyList<TimesheetDay> Days, IReadOnlyList<TimesheetPerson> People);
public record TimesheetDay(DateOnly Date, DayOfWeek DayOfWeek, HolidayKind Holiday);
public record TimesheetCell(
    DateOnly Date, int Minutes, int BreakMinutes, DateTime? FirstIn, DateTime? LastOut, TimeOffType? Leave, TimesheetFlag Flag, decimal Hours);
public record TimesheetPerson(
    Guid UserId, string FullName, string? PositionName, IReadOnlyList<TimesheetCell> Cells,
    int WorkedDays, decimal TotalHours, decimal NormalHours, decimal OvertimeHours, int HolidayDays,
    int AnnualLeaveDays, int SickDays, int UnpaidDays, int ExcuseDays, int AbsentDays,
    bool IsClosed, TimesheetApprovalDto Approval, bool CanSend,
    // Kişi pusulasının kâğıt bilgileri.
    DateOnly? EmploymentStartDate, DateOnly? EmploymentEndDate, string? PayrollCode, DayOfWeek? WeeklyRestDay,
    IReadOnlyList<string> BranchNames);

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
        // Şube seçimi kişiyi süzer, saatleri değil: ay sonu hesabı kişiye aittir.
        if (q.BranchId is { } branch)
            users = users.Where(u => db.UserBranches.Any(ub => ub.UserId == u.Id && ub.BranchId == branch)
                || db.TimeClocks.Any(t => t.UserId == u.Id && t.BranchId == branch && t.CheckInTime >= fromDt && t.CheckInTime < toDt));
        var people = await users.OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Select(u => new
            {
                u.Id, u.FullName, u.IsActive, Position = u.Position != null ? u.Position.Name : null,
                u.EmploymentStartDate, u.EmploymentEndDate, u.PayrollCode, u.WeeklyRestDay,
                NotStaff = db.UserRoles.Any(x => x.UserId == u.Id && (x.Role.Type == RoleType.Owner || x.Role.Type == RoleType.Supplier))
            })
            .ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();

        var branchNames = (await db.UserBranches.Where(ub => ids.Contains(ub.UserId))
                .Select(ub => new { ub.UserId, ub.Branch.Name }).ToListAsync(ct))
            .ToLookup(x => x.UserId, x => x.Name);
        var undecided = db.TimeClocks.Where(ClockPending.Undecided).Select(t => t.Id);
        var clocks = (await db.TimeClocks
                .Where(t => ids.Contains(t.UserId) && t.CheckInTime >= fromDt && t.CheckInTime < toDt)
                .Select(t => new
                {
                    t.UserId, t.CheckInTime, t.CheckOutTime,
                    Pending = undecided.Contains(t.Id)
                })
                .ToListAsync(ct)).ToLookup(t => t.UserId);
        var shifts = (await db.Shifts
                .Where(s => s.UserId != null && ids.Contains(s.UserId.Value) && s.Status != ShiftStatus.Draft
                    && s.StartTime >= fromDt && s.StartTime < toDt)
                .Select(s => new { s.UserId, s.StartTime, s.EndTime }).ToListAsync(ct))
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
        var sendsTo = scope.Can(Permission.ClockFix) && to < today
            ? (await scope.SubordinateIds(db).ToListAsync(ct)).ToHashSet()
            : [];

        var rows = new List<TimesheetPerson>();
        foreach (var p in people)
        {
            var mine = clocks[p.Id].ToList();
            // Pasif kişi ve sahip yalnız o ay kaydı varsa cetvele girer.
            if (mine.Count == 0 && !records[p.Id].Any()
                && (!p.IsActive || p.NotStaff)) continue;

            var summary = await calculator.CalculateForUserAsync(p.Id, from, to, ct);
            var worked = summary.Days.ToDictionary(d => d.Day);
            var cells = days.Select(day =>
            {
                var clocked = mine.Where(c => DateOnly.FromDateTime(c.CheckInTime) == day).ToList();
                worked.TryGetValue(day, out var w);
                var leave = leaves[p.Id].FirstOrDefault(l => l.StartDate <= day && l.EndDate >= day);
                var flag = clocked.Any(c => c.CheckOutTime == null && TimesheetApprovals.OutMissing(c.CheckInTime, now)) ? TimesheetFlag.MissingOut
                    : clocked.Any(c => c.Pending) ? TimesheetFlag.Pending
                    : clocked.Count == 0 && leave is null && day < today
                        && shifts[p.Id].Any(s => DateOnly.FromDateTime(s.StartTime) == day && s.EndTime < now) ? TimesheetFlag.Absent
                    : TimesheetFlag.None;
                return new TimesheetCell(day, w?.PaidMinutes ?? 0, w?.BreakMinutes ?? 0,
                    clocked.Count == 0 ? null : clocked.Min(c => c.CheckInTime), w?.LastOut, leave?.Type, flag, w?.Hours ?? 0);
            }).ToList();

            var frozen = records[p.Id].FirstOrDefault(o => o.PeriodStart == from && o.PeriodEnd == to);
            var approval = TimesheetApprovals.State(approvals.GetValueOrDefault(p.Id), summary.Days);
            var blocked = cells.Any(c => c.Flag is TimesheetFlag.MissingOut or TimesheetFlag.Pending);
            int Leave(TimeOffType type) => cells.Count(c => c.Leave == type);
            rows.Add(new TimesheetPerson(p.Id, p.FullName, p.Position, cells,
                summary.Days.Count,
                frozen?.TotalHours ?? summary.TotalHours, frozen?.NormalHours ?? summary.NormalHours, frozen?.OvertimeHours ?? summary.OvertimeHours,
                summary.Days.Count(PayrollDays.WorkedOnHoliday),
                Leave(TimeOffType.AnnualPaid), Leave(TimeOffType.Sick), Leave(TimeOffType.Unpaid), Leave(TimeOffType.Excuse),
                cells.Count(c => c.Flag == TimesheetFlag.Absent),
                records[p.Id].Any(), approval,
                sendsTo.Contains(p.Id) && p.Id != scope.UserId && p.IsActive && summary.Days.Count > 0 && !blocked
                    && approval.State is not (TimesheetState.Waiting or TimesheetState.Approved),
                p.EmploymentStartDate, p.EmploymentEndDate, p.PayrollCode, p.WeeklyRestDay,
                branchNames[p.Id].Order(StringComparer.Create(System.Globalization.CultureInfo.GetCultureInfo("tr-TR"), false)).ToList()));
        }

        var tenantId = await db.Users.Where(u => u.Id == scope.UserId).Select(u => u.TenantId).FirstAsync(ct);
        var business = await db.Tenants.Where(t => t.Id == tenantId).Select(t => t.Name).FirstOrDefaultAsync(ct) ?? "";
        var branchName = q.BranchId is { } b ? await db.Branches.Where(x => x.Id == b).Select(x => x.Name).FirstOrDefaultAsync(ct) : null;
        return new TimesheetDto(from, from, to, business, branchName,
            days.Select(d => new TimesheetDay(d, d.DayOfWeek, HolidayCalendar.StartsAt(d) is not { } start ? HolidayKind.None
                : start == TimeOnly.MinValue ? HolidayKind.Full : HolidayKind.Half)).ToList(),
            rows);
    }

    public async Task<TimesheetFile> Handle(ExportTimesheetQuery q, CancellationToken ct)
    {
        var sheet = await Handle(new TimesheetQuery(q.Month, q.BranchId), ct);
        return new TimesheetFile(Workbook(sheet), $"puantaj_{sheet.From:yyyy-MM}.xlsx");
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
            new XlsxCell[] { new($"Puantaj · {DateText.Month(t.Month)}", XlsxStyle.Title) }
        };
        string[] totals = ["Çalışılan gün", "Toplam saat", "Normal", "Fazla mesai", "Resmi tatil", "Yıllık izin", "Rapor", "Ücretsiz", "Mazeret", "Gelmedi"];
        XlsxCell[] Totals(TimesheetPerson p) =>
        [
            Count(p.WorkedDays), new(p.TotalHours, XlsxStyle.Total), Num(p.NormalHours), p.OvertimeHours == 0 ? new(null, XlsxStyle.Number) : Num(p.OvertimeHours), Count(p.HolidayDays),
            Count(p.AnnualLeaveDays), Count(p.SickDays), Count(p.UnpaidDays), Count(p.ExcuseDays), Count(p.AbsentDays)
        ];
        static XlsxCell Cell(TimesheetCell c, bool shaded)
        {
            if (c.Flag != TimesheetFlag.MissingOut && c.Minutes > 0)
                return new(c.Hours, shaded ? XlsxStyle.NumberShaded : XlsxStyle.Number);
            var mark = c.Flag == TimesheetFlag.MissingOut ? "?" : c.Leave switch
            {
                TimeOffType.AnnualPaid => "Yİ",
                TimeOffType.Unpaid => "Üİ",
                TimeOffType.Sick => "R",
                TimeOffType.Excuse => "M",
                _ => c.Flag == TimesheetFlag.Absent ? "D" : null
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
        grid.Add([new("Günlük hücreler ondalık saattir (8,50 = 8 saat 30 dakika), molalar düşülmüştür. İzin ve rapor sütunları takvim günüdür.")]);
        grid.Add([new("Yİ: yıllık izin, Üİ: ücretsiz izin, R: rapor, M: mazeret, D: vardiyası vardı, gelmedi, ?: çıkışı eksik. Koyu sütunlar hafta sonu ve resmi tatil.")]);

        var summary = new List<IReadOnlyList<XlsxCell>>(title)
        {
            new[] { Head("Ad Soyad"), Head("Pozisyon") }.Concat(totals.Select(Head)).ToList()
        };
        summary.AddRange(t.People.Select(p => new[] { new XlsxCell(p.FullName, XlsxStyle.Name), new XlsxCell(p.PositionName, XlsxStyle.Name) }.Concat(Totals(p)).ToList()));

        return XlsxBuilder.Build(
        [
            new XlsxSheet("Puantaj", grid, new[] { 24d }.Concat(t.Days.Select(_ => 5.5)).Concat(totals.Select(_ => 10d)).Append(16d).ToList(), 3),
            new XlsxSheet("Özet", summary, new[] { 24d, 16d }.Concat(totals.Select(_ => 13d)).ToList(), 3)
        ]);
    }

    public async Task<SendTimesheetsResult> Handle(SendTimesheetsCommand r, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var month = PayrollMonth.Of(r.Month);
        var fromDt = month.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var toDt = month.AddMonths(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var everyone = r.UserIds is not { Count: > 0 };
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
                    t.CheckInTime, Open = t.CheckOutTime == null,
                    Pending = undecided.Contains(t.Id)
                })
                .ToListAsync(ct);
            if (clocks.Count == 0) { if (!everyone) Skip("Bu ay kaydı yok."); continue; }

            var summary = await calculator.CalculateForUserAsync(p.Id, month, PayrollMonth.End(month), ct);
            var latest = await db.TimesheetApprovals.Where(a => a.UserId == p.Id && a.Month == month)
                .OrderByDescending(a => a.SentAt).FirstOrDefaultAsync(ct);
            // Toplu gönderimde onaylanan ve yanıt beklenen tekrar rahatsız edilmez.
            if (everyone && TimesheetApprovals.State(latest, summary.Days).State is TimesheetState.Waiting or TimesheetState.Approved) continue;
            string Days(IEnumerable<DateTime> list) => string.Join(", ", list.Order().Select(d => d.ToString("dd.MM")).Distinct());
            if (clocks.Any(c => c.Open)) { Skip($"Çıkışı girilmemiş kayıt var ({Days(clocks.Where(c => c.Open).Select(c => c.CheckInTime))})."); continue; }
            if (clocks.Any(c => c.Pending)) { Skip($"Onay bekleyen giriş-çıkış ya da mola var ({Days(clocks.Where(c => c.Pending).Select(c => c.CheckInTime))})."); continue; }

            var approval = new TimesheetApproval
            {
                UserId = p.Id, Month = month, SentAt = DateTime.UtcNow, SentByUserId = scope.UserId,
                Fingerprint = TimesheetApprovals.Fingerprint(summary.Days), TotalHours = summary.TotalHours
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
            if (TimesheetApprovals.Fingerprint(summary.Days) != approval.Fingerprint)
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
            await Notifier.AddToApproversAsync(db, branches, [me], Permission.ClockFix, NotificationType.TimesheetDisputed,
                $"{name}, {about} için itiraz etti: {approval.Note}", approval.Id, ct);
        }
        await db.SaveChangesAsync(ct);
    }
}
