using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.ChecklistRuns.Correct;

// Sınır dışı ölçümden sonra ne yapıldığını yazar ("kapı aralık kalmış, kapattım"). İş durdurmaz:
// not yazılmasa da liste biter, eksik not defterde görünür.
public record CorrectReadingCommand(Guid RunId, Guid ItemId, string Note) : IRequest<Unit>;

public class CorrectReadingValidator : AbstractValidator<CorrectReadingCommand>
{
    public CorrectReadingValidator()
    {
        RuleFor(x => x.Note)
            .NotEmpty().WithMessage("Ne yaptığını kısaca yaz.")
            .MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
    }
}

public class CorrectReadingHandler : IRequestHandler<CorrectReadingCommand, Unit>
{
    private readonly IShiftDbContext _db;

    public CorrectReadingHandler(IShiftDbContext db) => _db = db;

    public async Task<Unit> Handle(CorrectReadingCommand request, CancellationToken ct)
    {
        var reading = await _db.ChecklistReadings
            .Include(r => r.ChecklistRunItem.ChecklistRun)
            .Where(r => r.ChecklistRunItemId == request.ItemId && r.ChecklistRunItem.ChecklistRunId == request.RunId
                     && r.IsOut && r.Correction == null)
            .OrderByDescending(r => r.CreatedAt).FirstOrDefaultAsync(ct)
            ?? throw new InvalidOperationException("Not bekleyen ölçüm yok.");
        var run = reading.ChecklistRunItem.ChecklistRun;
        Measurements.EnsureOpen(run.InLogbook, run.RunDate);
        reading.Correction = request.Note.Trim();
        reading.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
