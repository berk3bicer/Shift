using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.PayItems;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Expenses;

// İşletme giderleri: yalnız sahip. Bordroya, ödenecek tutara ve personel ekranlarına karışmaz.
public record ExpensesQuery(DateOnly Month) : IRequest<IReadOnlyList<ExpenseDto>>;
public record ExpenseDto(
    Guid Id, string Title, decimal Amount, DateOnly SpentOn, Guid? BranchId, string? BranchName, string? Note,
    string? CreatedBy, bool Cancelled, DateTime CreatedAt);
public record AddExpenseCommand(string Title, decimal Amount, DateOnly SpentOn, Guid? BranchId = null, string? Note = null) : IRequest<Guid>;
public record CancelExpenseCommand(Guid Id) : IRequest;

public class ExpensesValidator : AbstractValidator<ExpensesQuery>
{
    public ExpensesValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class AddExpenseValidator : AbstractValidator<AddExpenseCommand>
{
    public AddExpenseValidator()
    {
        RuleFor(x => x.Title).Must(t => !string.IsNullOrWhiteSpace(t)).WithMessage("Giderin başlığını yaz.");
        RuleFor(x => x.Title).Must(t => (t?.Trim().Length ?? 0) <= 80).WithMessage("Başlık en çok 80 karakter olabilir.");
        RuleFor(x => x.Amount).Must(PayItemRules.ValidAmount).WithMessage(PayItemRules.AmountMessage);
        RuleFor(x => x.SpentOn).Must(d => d <= Today && d >= Today.AddYears(-1)).WithMessage("Harcama günü ileri bir tarih ya da bir yıldan eski olamaz.");
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
    }

    private static DateOnly Today => DateOnly.FromDateTime(BusinessTime.Now());
}

public class ExpenseHandlers(IShiftDbContext db, ICurrentUserProvider currentUser) :
    IRequestHandler<ExpensesQuery, IReadOnlyList<ExpenseDto>>, IRequestHandler<AddExpenseCommand, Guid>, IRequestHandler<CancelExpenseCommand>
{
    private Guid Me => currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    public async Task<IReadOnlyList<ExpenseDto>> Handle(ExpensesQuery q, CancellationToken ct)
    {
        var (from, to) = (PayrollMonth.Of(q.Month), PayrollMonth.End(q.Month));
        return await db.Expenses.Where(e => e.SpentOn >= from && e.SpentOn <= to)
            .OrderByDescending(e => e.SpentOn).ThenByDescending(e => e.CreatedAt)
            .Select(e => new ExpenseDto(
                e.Id, e.Title, e.Amount, e.SpentOn, e.BranchId, e.Branch != null ? e.Branch.Name : null, e.Note,
                db.Users.Where(u => u.Id == e.CreatedByUserId).Select(u => u.FullName).FirstOrDefault(),
                e.CancelledAt != null, e.CreatedAt))
            .ToListAsync(ct);
    }

    public async Task<Guid> Handle(AddExpenseCommand r, CancellationToken ct)
    {
        var me = Me;
        if (r.BranchId is { } branch && !await db.Branches.AnyAsync(b => b.Id == branch, ct))
            throw new KeyNotFoundException("Şube bulunamadı.");
        var expense = new Expense
        {
            Title = r.Title.Trim(), Amount = r.Amount, SpentOn = r.SpentOn, BranchId = r.BranchId,
            Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(), CreatedByUserId = me
        };
        db.Expenses.Add(expense);
        await db.SaveChangesAsync(ct);
        return expense.Id;
    }

    public async Task Handle(CancelExpenseCommand r, CancellationToken ct)
    {
        var me = Me;
        var expense = await db.Expenses.FirstOrDefaultAsync(e => e.Id == r.Id, ct)
            ?? throw new KeyNotFoundException("Gider bulunamadı.");
        if (expense.CancelledAt is not null) throw new InvalidOperationException("Bu gider zaten iptal edilmiş.");
        (expense.CancelledAt, expense.CancelledByUserId, expense.UpdatedAt) = (DateTime.UtcNow, me, DateTime.UtcNow);
        await db.SaveChangesAsync(ct);
    }
}
