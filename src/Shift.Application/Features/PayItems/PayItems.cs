using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.PayItems;

// Avans, kesinti, ek ödeme. Karar yalnız sahipte; ücreti gören yönetici yalnız bakar.
public record PayItemsQuery(DateOnly Month) : IRequest<PayItemsDto>;
// PaidLeaves: o aya düşen yıllık izin günleri. İzin ücreti saatlerden çıkmaz, pusula bunu hatırlatır.
public record PayItemsDto(DateOnly Month, bool CanEdit, IReadOnlyList<PayItemDto> Items, IReadOnlyList<PaidLeaveDto> PaidLeaves);
public record PaidLeaveDto(Guid UserId, decimal Days);
public record PayItemDto(
    Guid Id, Guid UserId, string FullName, PayItemKind Kind, decimal Amount, DateOnly Month, DateOnly GivenOn, string? Note,
    PayItemStatus Status, bool ByStaff, string? DecidedBy, DateTime? DecidedAt, string? DecisionNote,
    Guid? GroupId, int PartNo, int PartCount, bool MonthClosed, DateTime CreatedAt, string? Title = null);

public record AddPayItemCommand(Guid UserId, PayItemKind Kind, decimal Amount, DateOnly GivenOn, DateOnly Month, int Parts = 1, string? Note = null, string? Title = null)
    : IRequest<IReadOnlyList<Guid>>;
public record RequestAdvanceCommand(decimal Amount, string? Note = null) : IRequest<Guid>;
public record WithdrawAdvanceCommand(Guid Id) : IRequest;
public record DecideAdvanceCommand(Guid Id, bool Approve, decimal? Amount = null, DateOnly? Month = null, int Parts = 1, string? Note = null) : IRequest;
public record CancelPayItemCommand(Guid Id, bool WholeGroup = false) : IRequest<CancelPayItemResult>;
public record CancelPayItemResult(int Cancelled, int Kept);

public record MyPayItemsQuery(DateOnly? Month) : IRequest<MyPayItemsDto>;
public record MyPayItemsDto(bool AllowRequests, MyPayItemDto? Pending, IReadOnlyList<MyPayItemDto> Items);
public record MyPayItemDto(
    Guid Id, PayItemKind Kind, decimal Amount, DateOnly Month, DateOnly GivenOn, string? Note, PayItemStatus Status,
    string? DecisionNote, int PartNo, int PartCount, string? Title = null)
{
    public static MyPayItemDto From(PayItem i)
        => new(i.Id, i.Kind, i.Amount, i.Month, i.GivenOn, i.Note, i.Status, i.DecisionNote, i.PartNo, i.PartCount, i.Title);
}

public record GetAdvanceSettingsQuery : IRequest<AdvanceSettingsDto>;
public record AdvanceSettingsDto(bool AllowAdvanceRequests);
public record UpdateAdvanceSettingsCommand(bool AllowAdvanceRequests) : IRequest;

public static class PaidLeave
{
    public static async Task<IReadOnlyList<PaidLeaveDto>> InMonthAsync(
        IShiftDbContext db, IQueryable<Guid> users, DateOnly month, CancellationToken ct)
    {
        var (from, to) = (PayrollMonth.Of(month), PayrollMonth.End(month));
        var rows = await db.TimeOffRequests
            .Where(t => users.Contains(t.UserId) && t.Status == TimeOffStatus.Approved && t.Type == TimeOffType.AnnualPaid
                && t.StartDate <= to && t.EndDate >= from)
            .Select(t => new { t.UserId, t.StartDate, t.EndDate, t.DeductedDays, t.User.WeeklyRestDay }).ToListAsync(ct);
        return rows.GroupBy(t => t.UserId).Select(g => new PaidLeaveDto(g.Key, g.Sum(t =>
        {
            if (t.StartDate >= from && t.EndDate <= to && t.DeductedDays is { } days) return days;
            return LeaveRules.CountDays(t.StartDate < from ? from : t.StartDate, t.EndDate > to ? to : t.EndDate, t.WeeklyRestDay);
        }))).Where(x => x.Days > 0).ToList();
    }
}

public static class PayItemRules
{
    public const decimal MaxAmount = 1_000_000m;
    public const int MaxParts = 12;
    public const string AmountMessage = "Tutarı sıfırdan büyük, en çok 1.000.000 TL olarak yaz.";

    public static bool ValidAmount(decimal a) => a > 0 && a <= MaxAmount && decimal.Round(a, 2) == a;

    // Kuruşu kuruşuna eşit taksit; artan kuruş ilk taksite.
    public static List<decimal> Split(decimal amount, int parts)
    {
        var each = Math.Floor(amount * 100 / parts) / 100;
        if (each <= 0) throw new InvalidOperationException("Tutar bu kadar taksite bölünemez.");
        var list = Enumerable.Repeat(each, parts).ToList();
        list[0] = amount - each * (parts - 1);
        return list;
    }
}

public class PayItemsValidator : AbstractValidator<PayItemsQuery>
{
    public PayItemsValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class AddPayItemValidator : AbstractValidator<AddPayItemCommand>
{
    public AddPayItemValidator()
    {
        RuleFor(x => x.Kind).IsInEnum().WithMessage("Kalem türünü seç.");
        RuleFor(x => x.Amount).Must(PayItemRules.ValidAmount).WithMessage(PayItemRules.AmountMessage);
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
        RuleFor(x => x.Note).NotEmpty().When(x => x.Kind == PayItemKind.Deduction).WithMessage("Kesintinin nedenini yaz.");
        RuleFor(x => x.Title).MaximumLength(60).WithMessage("Başlık en çok 60 karakter olabilir.");
        RuleFor(x => x.Title).Must(string.IsNullOrWhiteSpace).When(x => x.Kind != PayItemKind.Bonus).WithMessage("Başlık yalnız ek ödemede yazılır.");
        RuleFor(x => x.Parts).InclusiveBetween(1, PayItemRules.MaxParts).WithMessage("Taksit sayısı 1 ile 12 arasında olmalı.");
        RuleFor(x => x.Parts).Equal(1).When(x => x.Kind != PayItemKind.Advance).WithMessage("Yalnız avans taksitlendirilir.");
        RuleFor(x => x.GivenOn).Must(d => d <= Today && d >= Today.AddYears(-1)).WithMessage("İşlem günü ileri bir tarih ya da bir yıldan eski olamaz.");
        RuleFor(x => x).Must(x => PayrollMonth.Of(x.Month) >= PayrollMonth.Of(x.GivenOn).AddMonths(-1)
                && PayrollMonth.Of(x.Month) <= PayrollMonth.Of(x.GivenOn).AddMonths(12))
            .When(x => PayrollMonth.Valid(x.GivenOn))
            .WithMessage("Hesap ayı, işlem gününden en çok bir ay önce ya da on iki ay sonra olabilir.");
    }

    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());
}

public class RequestAdvanceValidator : AbstractValidator<RequestAdvanceCommand>
{
    public RequestAdvanceValidator()
    {
        RuleFor(x => x.Amount).Must(PayItemRules.ValidAmount).WithMessage(PayItemRules.AmountMessage);
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
    }
}

public class DecideAdvanceValidator : AbstractValidator<DecideAdvanceCommand>
{
    public DecideAdvanceValidator()
    {
        RuleFor(x => x.Amount).Must(a => a is null || PayItemRules.ValidAmount(a.Value)).WithMessage(PayItemRules.AmountMessage);
        RuleFor(x => x.Parts).InclusiveBetween(1, PayItemRules.MaxParts).WithMessage("Taksit sayısı 1 ile 12 arasında olmalı.");
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
        RuleFor(x => x.Month).Must(m => m is null
                || (PayrollMonth.Of(m.Value) >= Current.AddMonths(-1) && PayrollMonth.Of(m.Value) <= Current.AddMonths(12)))
            .WithMessage("Hesap ayı en çok bir ay önce ya da on iki ay sonra olabilir.");
    }

    private static DateOnly Current => PayrollMonth.Of(DateOnly.FromDateTime(BusinessTime.Now()));
}

public class PayItemHandlers(IShiftDbContext db, ICurrentUserProvider currentUser) :
    IRequestHandler<PayItemsQuery, PayItemsDto>, IRequestHandler<AddPayItemCommand, IReadOnlyList<Guid>>,
    IRequestHandler<RequestAdvanceCommand, Guid>, IRequestHandler<WithdrawAdvanceCommand>, IRequestHandler<DecideAdvanceCommand>,
    IRequestHandler<CancelPayItemCommand, CancelPayItemResult>, IRequestHandler<MyPayItemsQuery, MyPayItemsDto>,
    IRequestHandler<GetAdvanceSettingsQuery, AdvanceSettingsDto>, IRequestHandler<UpdateAdvanceSettingsCommand>
{
    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());
    private Guid Me => currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    public async Task<PayItemsDto> Handle(PayItemsQuery q, CancellationToken ct)
    {
        var scope = await AccessScope.LoadAsync(db, currentUser, ct);
        var visible = scope.PayUserIds(db);
        var month = PayrollMonth.Of(q.Month);
        var items = await db.PayItems
            .Where(i => visible.Contains(i.UserId) && (i.Month == month || i.Status == PayItemStatus.Requested))
            .OrderByDescending(i => i.CreatedAt)
            .Select(i => new { Item = i, i.User.FullName, DecidedBy = db.Users.Where(u => u.Id == i.DecidedByUserId).Select(u => u.FullName).FirstOrDefault() })
            .ToListAsync(ct);
        var closed = new Dictionary<DateOnly, HashSet<Guid>>();
        foreach (var m in items.Select(x => x.Item.Month).Distinct())
            closed[m] = await PayrollMonth.ClosedUsersAsync(db, m, ct);
        return new(month, scope.IsOwner, items.Select(x => new PayItemDto(
            x.Item.Id, x.Item.UserId, x.FullName, x.Item.Kind, x.Item.Amount, x.Item.Month, x.Item.GivenOn, x.Item.Note, x.Item.Status,
            x.Item.ByStaff, x.DecidedBy, x.Item.DecidedAt, x.Item.DecisionNote, x.Item.GroupId, x.Item.PartNo, x.Item.PartCount,
            closed[x.Item.Month].Contains(x.Item.UserId), x.Item.CreatedAt, x.Item.Title)).ToList(),
            await PaidLeave.InMonthAsync(db, visible, month, ct));
    }

    public async Task<IReadOnlyList<Guid>> Handle(AddPayItemCommand r, CancellationToken ct)
    {
        var me = Me;
        if (!await db.Users.AnyAsync(u => u.Id == r.UserId && u.ErasedAt == null, ct))
            throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        var month = PayrollMonth.Of(r.Month);
        await EnsureOpenAsync(r.UserId, month, r.Parts, ct);

        var note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
        var title = string.IsNullOrWhiteSpace(r.Title) ? null : r.Title.Trim();
        var group = r.Parts > 1 ? Guid.NewGuid() : (Guid?)null;
        var rows = PayItemRules.Split(r.Amount, r.Parts).Select((amount, i) => new PayItem
        {
            UserId = r.UserId, Kind = r.Kind, Amount = amount, Month = month.AddMonths(i), GivenOn = r.GivenOn, Note = note, Title = title,
            Status = PayItemStatus.Active, DecidedByUserId = me, DecidedAt = DateTime.UtcNow,
            GroupId = group, PartNo = i + 1, PartCount = r.Parts
        }).ToList();
        db.PayItems.AddRange(rows);
        if (r.UserId != me)
        {
            var message = $"{Name(r.Kind)}{(title is null ? "" : $" ({title})")}: {DateText.Money(r.Amount)}, {Period(month, r.Parts)}.";
            if (r.Kind == PayItemKind.Deduction) message += $" Neden: {note}";
            Notifier.Add(db, r.UserId, NotificationType.PayItemAdded, message, rows[0].Id);
        }
        await db.SaveChangesAsync(ct);
        return rows.Select(x => x.Id).ToList();
    }

    public async Task<Guid> Handle(RequestAdvanceCommand r, CancellationToken ct)
    {
        var me = Me;
        if ((await AccessScope.LoadAsync(db, currentUser, ct)).IsOwner)
            throw new InvalidOperationException("İşletme sahibi avans talebi açmaz; avansı doğrudan ekle.");
        if (!await AllowedAsync(ct))
            throw new InvalidOperationException("Avans talebi kapalı. İşletme sahibiyle konuş.");
        if (await db.PayItems.AnyAsync(i => i.UserId == me && i.Status == PayItemStatus.Requested, ct))
            throw new InvalidOperationException("Bekleyen bir avans talebin var. Yanıtını bekle ya da geri çek.");

        var item = new PayItem
        {
            UserId = me, Kind = PayItemKind.Advance, Amount = r.Amount, GivenOn = Today, Month = PayrollMonth.Of(Today),
            Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(), Status = PayItemStatus.Requested, ByStaff = true
        };
        db.PayItems.Add(item);
        var name = await db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync(ct);
        var owners = await db.UserRoles.Where(ur => ur.Role.Type == RoleType.Owner).Select(ur => ur.UserId).ToListAsync(ct);
        foreach (var owner in owners.Distinct())
            Notifier.Add(db, owner, NotificationType.AdvanceRequested, $"{name}, {DateText.Money(r.Amount)} avans istiyor.", item.Id);
        await db.SaveChangesAsync(ct);
        return item.Id;
    }

    public async Task Handle(WithdrawAdvanceCommand r, CancellationToken ct)
    {
        var item = await FindAsync(r.Id, ct);
        if (item.UserId != Me) throw new ForbiddenAccessException("Yalnızca kendi talebini geri çekebilirsin.");
        if (item.Status != PayItemStatus.Requested) throw new InvalidOperationException("Bu talep zaten sonuçlanmış.");
        (item.Status, item.UpdatedAt) = (PayItemStatus.Cancelled, DateTime.UtcNow);
        await db.SaveChangesAsync(ct);
    }

    public async Task Handle(DecideAdvanceCommand r, CancellationToken ct)
    {
        var me = Me;
        var item = await FindAsync(r.Id, ct);
        if (item.Status != PayItemStatus.Requested) throw new InvalidOperationException("Bu talep zaten sonuçlanmış.");
        var note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
        (item.DecidedByUserId, item.DecidedAt, item.DecisionNote, item.UpdatedAt) = (me, DateTime.UtcNow, note, DateTime.UtcNow);

        string message;
        if (!r.Approve)
        {
            item.Status = PayItemStatus.Rejected;
            message = $"{DateText.Money(item.Amount)} avans talebin reddedildi.";
        }
        else
        {
            var amount = r.Amount ?? item.Amount;
            var month = PayrollMonth.Of(r.Month ?? Today);
            await EnsureOpenAsync(item.UserId, month, r.Parts, ct);
            var parts = PayItemRules.Split(amount, r.Parts);
            var group = r.Parts > 1 ? Guid.NewGuid() : (Guid?)null;
            // İlk taksit talebin kendisidir; kalanlar yeni satır.
            (item.Status, item.Amount, item.Month, item.GivenOn) = (PayItemStatus.Active, parts[0], month, Today);
            (item.GroupId, item.PartNo, item.PartCount) = (group, 1, r.Parts);
            for (var i = 1; i < r.Parts; i++)
                db.PayItems.Add(new PayItem
                {
                    UserId = item.UserId, Kind = item.Kind, Amount = parts[i], Month = month.AddMonths(i), GivenOn = Today,
                    Note = item.Note, Status = PayItemStatus.Active, ByStaff = true, DecidedByUserId = me, DecidedAt = DateTime.UtcNow,
                    DecisionNote = note, GroupId = group, PartNo = i + 1, PartCount = r.Parts
                });
            message = $"{DateText.Money(amount)} avansın onaylandı, {Period(month, r.Parts)}.";
        }
        if (note is not null) message += $" Not: {note}";
        Notifier.Add(db, item.UserId, NotificationType.AdvanceDecided, message, item.Id);
        await db.SaveChangesAsync(ct);
    }

    public async Task<CancelPayItemResult> Handle(CancelPayItemCommand r, CancellationToken ct)
    {
        var me = Me;
        var item = await FindAsync(r.Id, ct);
        var rows = r.WholeGroup && item.GroupId is { } group
            ? await db.PayItems.Where(i => i.GroupId == group && i.Status == PayItemStatus.Active).ToListAsync(ct)
            : item.Status == PayItemStatus.Active ? [item] : [];
        if (rows.Count == 0) throw new InvalidOperationException("İptal edilecek geçerli bir kalem yok.");

        var open = new List<PayItem>();
        foreach (var row in rows)
            if (!(await PayrollMonth.ClosedUsersAsync(db, row.Month, ct)).Contains(row.UserId)) open.Add(row);
        if (open.Count == 0 && !r.WholeGroup)
            throw new InvalidOperationException($"{DateText.Month(item.Month)} kapandı. İptal için önce kilidi aç.");

        foreach (var row in open)
            (row.Status, row.DecidedByUserId, row.DecidedAt, row.UpdatedAt) = (PayItemStatus.Cancelled, me, DateTime.UtcNow, DateTime.UtcNow);
        if (open.Count > 0 && item.UserId != me)
            Notifier.Add(db, item.UserId, NotificationType.PayItemAdded,
                $"{DateText.Money(open.Sum(x => x.Amount))} {Name(item.Kind).ToLower(System.Globalization.CultureInfo.GetCultureInfo("tr-TR"))} kaydı iptal edildi.", item.Id);
        await db.SaveChangesAsync(ct);
        return new(open.Count, rows.Count - open.Count);
    }

    public async Task<MyPayItemsDto> Handle(MyPayItemsQuery q, CancellationToken ct)
    {
        var me = Me;
        var mine = db.PayItems.Where(i => i.UserId == me);
        var pending = await mine.FirstOrDefaultAsync(i => i.Status == PayItemStatus.Requested, ct);
        if (q.Month is { } m)
        {
            var month = PayrollMonth.Of(m);
            mine = mine.Where(i => i.Month == month);
        }
        var items = await mine.OrderByDescending(i => i.Month).ThenByDescending(i => i.CreatedAt).Take(100).ToListAsync(ct);
        return new(await AllowedAsync(ct), pending is null ? null : MyPayItemDto.From(pending), items.Select(MyPayItemDto.From).ToList());
    }

    public async Task<AdvanceSettingsDto> Handle(GetAdvanceSettingsQuery q, CancellationToken ct) => new(await AllowedAsync(ct));

    public async Task Handle(UpdateAdvanceSettingsCommand r, CancellationToken ct)
    {
        var s = await db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (s is null) db.OvertimeSettings.Add(s = new Domain.Entities.OvertimeSettings());
        else s.UpdatedAt = DateTime.UtcNow;
        s.AllowAdvanceRequests = r.AllowAdvanceRequests;
        await db.SaveChangesAsync(ct);
    }

    private async Task<bool> AllowedAsync(CancellationToken ct)
        => (await db.OvertimeSettings.FirstOrDefaultAsync(ct))?.AllowAdvanceRequests ?? true;

    private async Task<PayItem> FindAsync(Guid id, CancellationToken ct)
        => await db.PayItems.FirstOrDefaultAsync(i => i.Id == id, ct) ?? throw new KeyNotFoundException("Kayıt bulunamadı.");

    // Yazılacak ayların hiçbiri kapanmış olmamalı: donmuş ayın ödemesi sonradan değişmesin.
    private async Task EnsureOpenAsync(Guid userId, DateOnly month, int parts, CancellationToken ct)
    {
        for (var i = 0; i < parts; i++)
            if ((await PayrollMonth.ClosedUsersAsync(db, month.AddMonths(i), ct)).Contains(userId))
                throw new InvalidOperationException($"{DateText.Month(month.AddMonths(i))} kapandı. Daha sonraki bir ay seç ya da kilidi aç.");
    }

    private static string Name(PayItemKind kind) => kind switch
    {
        PayItemKind.Advance => "Avans",
        PayItemKind.Deduction => "Kesinti",
        _ => "Ek ödeme"
    };

    private static string Period(DateOnly month, int parts)
        => parts == 1 ? $"{DateText.Month(month)} hesabına" : $"{parts} taksit, ilki {DateText.Month(month)} hesabına";
}
