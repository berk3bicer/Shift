using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.Delete;

// Az önce doldurulan haftayı geri alır (şablon ya da kopya). Yalnız hâlâ TASLAK olanları siler;
// bu arada yayınlanmış vardiyaya dokunmaz. Silinen sayısını döner.
public record DeleteDraftsCommand(Guid BranchId, IReadOnlyList<Guid> ShiftIds) : IRequest<int>;

public class DeleteDraftsValidator : AbstractValidator<DeleteDraftsCommand>
{
    public DeleteDraftsValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.ShiftIds).NotEmpty().Must(ids => ids is null || ids.Count <= 1000);
    }
}

public class DeleteDraftsHandler : IRequestHandler<DeleteDraftsCommand, int>
{
    private readonly IShiftDbContext _db;

    public DeleteDraftsHandler(IShiftDbContext db) => _db = db;

    public async Task<int> Handle(DeleteDraftsCommand r, CancellationToken ct)
    {
        var drafts = await _db.Shifts
            .Where(s => s.BranchId == r.BranchId && s.Status == ShiftStatus.Draft && r.ShiftIds.Contains(s.Id)).ToListAsync(ct);
        _db.Shifts.RemoveRange(drafts);
        await _db.SaveChangesAsync(ct);
        return drafts.Count;
    }
}
