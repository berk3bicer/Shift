using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeOff.Balance;

public record LeaveBalancesQuery : IRequest<IReadOnlyList<LeaveBalanceRow>>;
public record LeaveBalanceRow(
    Guid UserId, string FullName, string? PositionName, DateOnly? EmploymentStartDate, bool LeaveMinimumTwenty, DayOfWeek? WeeklyRestDay,
    bool HasOpening, DateOnly? OpeningDate, decimal? OpeningDays, decimal? Remaining, decimal UsedThisLeaveYear, decimal Planned,
    DateOnly? NextDate, int? NextDays, bool CanEdit);

public record LeaveCardQuery(Guid UserId) : IRequest<LeaveCardDto>;
public record LeaveCardDto(
    string BusinessName, Guid UserId, string FullName, string? PositionName, DateOnly? EmploymentStartDate,
    bool LeaveMinimumTwenty, DayOfWeek? WeeklyRestDay, decimal? Remaining, IReadOnlyList<LeaveCardLine> Movements);
public record LeaveCardLine(
    LeaveMovementKind Kind, DateOnly Date, decimal Days, decimal Balance, int? Year, DateOnly? StartDate, DateOnly? EndDate,
    Guid? TimeOffRequestId, Guid? EntryId, string? Note, string? AddedBy);

public record SetLeaveSetupCommand(Guid UserId, DateOnly EmploymentStartDate, bool LeaveMinimumTwenty, DayOfWeek? WeeklyRestDay, decimal? OpeningDays = null) : IRequest;
public record AddLeaveAdjustmentCommand(Guid UserId, decimal Days, string Note) : IRequest<Guid>;
public record RemoveLeaveAdjustmentCommand(Guid Id) : IRequest;

// UserId boşsa kişinin kendisi. Personele yalnız gün ve bakiye döner.
public record TimeOffPreviewQuery(Guid? UserId, DateOnly StartDate, DateOnly EndDate, TimeOffType Type, Guid? ExceptId = null) : IRequest<TimeOffPreviewDto>;
public record TimeOffPreviewDto(decimal Days, decimal? Remaining, decimal? RemainingAfter, IReadOnlyList<SameDayLeave>? SameDays, int? ShiftCount);
public record SameDayLeave(string FullName, DateOnly StartDate, DateOnly EndDate);

public record RecordTimeOffCommand(Guid UserId, DateOnly StartDate, DateOnly EndDate, TimeOffType Type, decimal? Days = null, string? Note = null) : IRequest<Guid>;

public record MyLeaveQuery : IRequest<MyLeaveDto>;
public record MyLeaveDto(decimal? Remaining, decimal Planned, DateOnly? NextDate, int? NextDays, bool HasSetup);

public class SetLeaveSetupValidator : AbstractValidator<SetLeaveSetupCommand>
{
    public SetLeaveSetupValidator()
    {
        RuleFor(x => x.EmploymentStartDate).Must(d => d >= new DateOnly(1970, 1, 1) && d <= DateOnly.FromDateTime(BusinessTime.Now()).AddDays(60))
            .WithMessage("İşe giriş tarihi 1970'ten eski ve 60 günden ileri olamaz.");
        RuleFor(x => x.WeeklyRestDay).IsInEnum().WithMessage("Hafta tatili gününü listeden seç.");
        RuleFor(x => x.OpeningDays).Must(d => d is null || (d is >= 0 and <= 400 && LeaveRules.IsHalfStep(d.Value)))
            .WithMessage("Kalan izin günü 0 ile 400 arasında ve yarımın katı olmalı.");
    }
}

public class AddLeaveAdjustmentValidator : AbstractValidator<AddLeaveAdjustmentCommand>
{
    public AddLeaveAdjustmentValidator()
    {
        RuleFor(x => x.Days).Must(d => d != 0 && d is >= -400 and <= 400 && LeaveRules.IsHalfStep(d))
            .WithMessage("Gün sayısını sıfırdan farklı ve yarımın katı olarak yaz.");
        RuleFor(x => x.Note).NotEmpty().WithMessage("Düzeltmenin nedenini yaz.").MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
    }
}

public class TimeOffPreviewValidator : AbstractValidator<TimeOffPreviewQuery>
{
    public TimeOffPreviewValidator()
    {
        RuleFor(x => x).Must(x => x.EndDate >= x.StartDate && x.EndDate.DayNumber - x.StartDate.DayNumber < 366)
            .WithMessage("Bitiş başlangıçtan önce olamaz, izin en çok 366 gün olabilir.");
        RuleFor(x => x.Type).IsInEnum();
    }
}

public class RecordTimeOffValidator : AbstractValidator<RecordTimeOffCommand>
{
    public RecordTimeOffValidator()
    {
        RuleFor(x => x).Must(x => x.EndDate >= x.StartDate && x.EndDate.DayNumber - x.StartDate.DayNumber < 366)
            .WithMessage("Bitiş başlangıçtan önce olamaz, izin en çok 366 gün olabilir.");
        RuleFor(x => x.Type).IsInEnum().WithMessage("İzin türünü seç.");
        RuleFor(x => x.Note).MaximumLength(500).WithMessage("Not en çok 500 karakter olabilir.");
    }
}

public class LeaveHandlers(IShiftDbContext db, ICurrentUserProvider currentUser) :
    IRequestHandler<LeaveBalancesQuery, IReadOnlyList<LeaveBalanceRow>>, IRequestHandler<LeaveCardQuery, LeaveCardDto>,
    IRequestHandler<SetLeaveSetupCommand>, IRequestHandler<AddLeaveAdjustmentCommand, Guid>, IRequestHandler<RemoveLeaveAdjustmentCommand>,
    IRequestHandler<TimeOffPreviewQuery, TimeOffPreviewDto>, IRequestHandler<RecordTimeOffCommand, Guid>,
    IRequestHandler<MyLeaveQuery, MyLeaveDto>
{
    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());
    private Guid Me => currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    private record Person(Guid Id, string FullName, string? Position, DateOnly? Start, bool MinimumTwenty, DayOfWeek? RestDay);
    private record Book(Person Person, IReadOnlyList<LeaveLine> Entries, IReadOnlyList<LeaveSpan> Leaves)
    {
        public LeaveState? State(LeaveSpan? extra = null, Guid? except = null)
            => LeaveRules.State(Person.Start, Person.MinimumTwenty, Person.RestDay, Entries,
                Leaves.Where(l => l.Id != except).Concat(extra is null ? [] : [extra]).ToList(), Today);
    }

    // Kişiler, defter satırları ve onaylı yıllık izinler toplu çekilir; hesap bellekte.
    private async Task<List<Book>> BooksAsync(IQueryable<User> users, CancellationToken ct)
    {
        var people = await users.OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Select(u => new Person(u.Id, u.FullName, u.Position != null ? u.Position.Name : null,
                u.EmploymentStartDate, u.LeaveMinimumTwenty, u.WeeklyRestDay))
            .ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();
        var entries = (await db.LeaveEntries.Where(e => ids.Contains(e.UserId)).ToListAsync(ct)).ToLookup(e => e.UserId,
            e => new LeaveLine(e.Kind == LeaveEntryKind.Opening ? LeaveMovementKind.Opening : LeaveMovementKind.Adjustment,
                e.Date, e.Days, e.Id, e.Note, e.CreatedByUserId,
                e.Kind == LeaveEntryKind.Opening ? e.UpdatedAt ?? e.CreatedAt : e.CreatedAt));
        var leaves = (await db.TimeOffRequests
                .Where(t => ids.Contains(t.UserId) && t.Status == TimeOffStatus.Approved && t.Type == TimeOffType.AnnualPaid)
                .Select(t => new { t.UserId, t.Id, t.StartDate, t.EndDate, t.DeductedDays }).ToListAsync(ct))
            .ToLookup(t => t.UserId, t => new LeaveSpan(t.Id, t.StartDate, t.EndDate, t.DeductedDays));
        return people.Select(p => new Book(p, entries[p.Id].ToList(), leaves[p.Id].ToList())).ToList();
    }

    private async Task<Book> BookAsync(Guid userId, CancellationToken ct)
        => (await BooksAsync(db.Users.Where(u => u.Id == userId && u.ErasedAt == null), ct)).FirstOrDefault()
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");

    public async Task<IReadOnlyList<LeaveBalanceRow>> Handle(LeaveBalancesQuery q, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var visible = scope.PayUserIds(db);   // kendisi + karar verdiği kişiler
        var decides = (await scope.SubordinateIds(db).ToListAsync(ct)).ToHashSet();
        // İşletme sahibi çalışan değildir: işe giriş tarihi girilmediyse listede ve eksik sayısında durmaz.
        var books = await BooksAsync(db.Users.Where(UserStates.ActiveOrPending).Where(u => visible.Contains(u.Id)
            && (u.EmploymentStartDate != null || !db.UserRoles.Any(r => r.UserId == u.Id && r.Role.Type == RoleType.Owner))), ct);
        return books.Select(b =>
        {
            var s = b.State();
            var opening = b.Entries.FirstOrDefault(e => e.Kind == LeaveMovementKind.Opening);
            var p = b.Person;
            return new LeaveBalanceRow(p.Id, p.FullName, p.Position, p.Start, p.MinimumTwenty, p.RestDay,
                opening is not null, opening?.Date, opening?.Days, s?.Remaining, s?.UsedThisLeaveYear ?? 0, s?.Planned ?? 0,
                s?.NextDate, s?.NextDays, decides.Contains(p.Id));
        }).ToList();
    }

    public async Task<LeaveCardDto> Handle(LeaveCardQuery q, CancellationToken ct)
    {
        var book = await BookAsync(q.UserId, ct);
        var state = book.State();
        var authors = book.Entries.Select(e => e.AddedBy).Distinct().ToList();
        var names = await db.Users.Where(u => authors.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName, ct);
        var tenantId = await db.Users.Where(u => u.Id == q.UserId).Select(u => u.TenantId).FirstAsync(ct);
        var business = await db.Tenants.Where(t => t.Id == tenantId).Select(t => t.Name).FirstOrDefaultAsync(ct) ?? "";
        decimal running = 0;
        var lines = (state?.Movements ?? []).Select(m => new LeaveCardLine(
            m.Kind, m.Date, m.Days, running += m.Days, m.Year, m.Leave?.From, m.Leave?.To, m.Leave?.Id, m.EntryId, m.Note,
            m.AddedByUserId is { } by ? names.GetValueOrDefault(by) : null)).ToList();
        var p = book.Person;
        return new LeaveCardDto(business, p.Id, p.FullName, p.Position, p.Start, p.MinimumTwenty, p.RestDay, state?.Remaining, lines);
    }

    public async Task Handle(SetLeaveSetupCommand r, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == r.UserId && u.ErasedAt == null, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        var opening = await db.LeaveEntries.FirstOrDefaultAsync(e => e.UserId == r.UserId && e.Kind == LeaveEntryKind.Opening, ct);
        // Eski çalışanın geçmişte kullandığı izin kayıtlı değil: bütün yılların hakkı birikmiş görünürdü.
        // Tarih aynı kalıyorsa sorulmaz: kişi bir yılını burada doldurmuş olabilir.
        if (opening is null && r.OpeningDays is null && r.EmploymentStartDate != user.EmploymentStartDate
            && r.EmploymentStartDate.AddYears(1) < Today)
            throw new InvalidOperationException("Bugün itibarıyla kalan izin gününü yaz.");

        (user.EmploymentStartDate, user.LeaveMinimumTwenty, user.WeeklyRestDay, user.UpdatedAt) =
            (r.EmploymentStartDate, r.LeaveMinimumTwenty, r.WeeklyRestDay, DateTime.UtcNow);
        if (r.OpeningDays is { } days)
        {
            if (opening is null)
                db.LeaveEntries.Add(new LeaveEntry { UserId = r.UserId, Kind = LeaveEntryKind.Opening, Date = Today, Days = days, CreatedByUserId = Me });
            else   // aynı sayı yazılsa da bugünün rakamıdır, baştan sayılır
                (opening.Days, opening.Date, opening.CreatedByUserId, opening.UpdatedAt) = (days, Today, Me, DateTime.UtcNow);
        }
        await db.SaveChangesAsync(ct);
    }

    public async Task<Guid> Handle(AddLeaveAdjustmentCommand r, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == r.UserId && u.ErasedAt == null, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        if (user.EmploymentStartDate is null)
            throw new InvalidOperationException("Önce işe giriş tarihini yaz.");
        var entry = new LeaveEntry
        {
            UserId = r.UserId, Kind = LeaveEntryKind.Adjustment, Date = Today, Days = r.Days, Note = r.Note.Trim(), CreatedByUserId = Me
        };
        db.LeaveEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        return entry.Id;
    }

    public async Task Handle(RemoveLeaveAdjustmentCommand r, CancellationToken ct)
    {
        var entry = await db.LeaveEntries.FirstOrDefaultAsync(e => e.Id == r.Id && e.Kind == LeaveEntryKind.Adjustment, ct)
            ?? throw new KeyNotFoundException("Düzeltme bulunamadı.");
        db.LeaveEntries.Remove(entry);
        await db.SaveChangesAsync(ct);
    }

    public async Task<TimeOffPreviewDto> Handle(TimeOffPreviewQuery r, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var userId = r.UserId ?? scope.UserId;
        var book = await BookAsync(userId, ct);
        var days = LeaveRules.CountDays(r.StartDate, r.EndDate, book.Person.RestDay);
        var remaining = book.State(except: r.ExceptId)?.Remaining;
        // Açılış bakiyesiyle kesişen izin kısmen düşer: "sonra" rakamı aynı hesaptan gelsin.
        var after = r.Type == TimeOffType.AnnualPaid
            ? book.State(new LeaveSpan(Guid.Empty, r.StartDate, r.EndDate, null), r.ExceptId)?.Remaining
            : remaining;
        if (!scope.Can(Permission.TimeOff))
            return new(days, remaining, after, null, null);

        var visible = scope.VisibleUserIds(db);
        var branches = await db.UserBranches.Where(ub => ub.UserId == userId).Select(ub => ub.BranchId).ToListAsync(ct);
        // İzin türü gösterilmez: hastalık bilgisi kimseye yayılmasın.
        var same = await db.TimeOffRequests
            .Where(t => t.Status == TimeOffStatus.Approved && t.UserId != userId && t.Id != r.ExceptId
                && t.StartDate <= r.EndDate && t.EndDate >= r.StartDate && visible.Contains(t.UserId)
                && db.UserBranches.Any(ub => ub.UserId == t.UserId && branches.Contains(ub.BranchId)))
            .OrderBy(t => t.StartDate).ThenBy(t => t.User.FullName)
            .Select(t => new SameDayLeave(t.User.FullName, t.StartDate, t.EndDate))
            .ToListAsync(ct);
        var from = r.StartDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = r.EndDate.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var shifts = await db.Shifts.CountAsync(s => s.UserId == userId && s.Status != ShiftStatus.Draft
            && s.StartTime >= from && s.StartTime < to, ct);
        return new(days, remaining, after, same, shifts);
    }

    public async Task<Guid> Handle(RecordTimeOffCommand r, CancellationToken ct)
    {
        var me = Me;
        var rest = await db.Users.Where(u => u.Id == r.UserId && u.ErasedAt == null).Select(u => new { u.WeeklyRestDay }).FirstOrDefaultAsync(ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        var clash = await db.TimeOffRequests
            .Where(t => t.UserId == r.UserId && (t.Status == TimeOffStatus.Approved || t.Status == TimeOffStatus.Pending)
                && t.StartDate <= r.EndDate && t.EndDate >= r.StartDate)
            .Select(t => t.Status).ToListAsync(ct);
        if (clash.Contains(TimeOffStatus.Approved))
            throw new InvalidOperationException("Bu günlerde onaylı izni zaten var. Tarihleri değiştir ya da önce onu iptal et.");
        if (clash.Count > 0)
            throw new InvalidOperationException("Bu günler için bekleyen talebi var, onu yanıtla.");

        var timeOff = new TimeOffRequest
        {
            UserId = r.UserId, StartDate = r.StartDate, EndDate = r.EndDate, Type = r.Type,
            Reason = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(),
            Status = TimeOffStatus.Approved, DecidedByUserId = me,
            DeductedDays = r.Type == TimeOffType.AnnualPaid ? LeaveRules.Deducted(r.Days, r.StartDate, r.EndDate, rest.WeeklyRestDay) : null
        };
        db.TimeOffRequests.Add(timeOff);
        if (r.UserId != me)
            Notifier.Add(db, r.UserId, NotificationType.TimeOffApproved, $"{DateText.Days(r.StartDate, r.EndDate)} iznin işlendi.", timeOff.Id);
        await db.SaveChangesAsync(ct);
        return timeOff.Id;
    }

    public async Task<MyLeaveDto> Handle(MyLeaveQuery q, CancellationToken ct)
    {
        var book = await BookAsync(Me, ct);
        var s = book.State();
        return new(s?.Remaining, s?.Planned ?? 0, s?.NextDate, s?.NextDays, book.Person.Start is not null);
    }
}
