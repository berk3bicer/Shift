using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using ShiftEntity = Shift.Domain.Entities.Shift;

namespace Shift.Application.Features.Shifts.CreateDays;

// Aynı saatleri birden çok güne taslak olarak ekler. UserId null = açık vardiya.
// End, Start'tan küçükse vardiya ertesi gün biter.
public record CreateShiftDaysCommand(
    Guid BranchId,
    Guid PositionId,
    Guid? UserId,
    IReadOnlyList<DateOnly> Days,
    TimeOnly Start,
    TimeOnly End,
    string? Notes
) : IRequest<CreateShiftDaysResult>;

public record CreatedShiftDay(Guid ShiftId, DateOnly Day);

public record CreateShiftDaysResult(
    IReadOnlyList<CreatedShiftDay> Shifts, IReadOnlyList<DateOnly> SkippedDays, IReadOnlyList<string> Warnings);

public class CreateShiftDaysValidator : AbstractValidator<CreateShiftDaysCommand>
{
    public CreateShiftDaysValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.PositionId).NotEmpty();
        RuleFor(x => x.Days).Must(d => d is { Count: > 0 } && d.Distinct().Count() <= 7)
            .WithMessage("En az 1, en çok 7 gün seç.");
        RuleFor(x => x.End).NotEqual(x => x.Start).WithMessage("Başlangıç ve bitiş saati farklı olmalı.");
        RuleFor(x => x.Notes).MaximumLength(500);
    }
}

public class CreateShiftDaysHandler(IShiftDbContext db, IShiftRuleChecker rules)
    : IRequestHandler<CreateShiftDaysCommand, CreateShiftDaysResult>
{
    public async Task<CreateShiftDaysResult> Handle(CreateShiftDaysCommand request, CancellationToken ct)
    {
        if (!await db.Branches.AnyAsync(b => b.Id == request.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        if (!await db.Positions.AnyAsync(p => p.Id == request.PositionId, ct))
            throw new InvalidOperationException("Pozisyon bulunamadı.");
        if (request.UserId is { } assignee && !await db.Users.AnyAsync(u => u.Id == assignee, ct))
            throw new InvalidOperationException("Atanacak personel bulunamadı.");

        var wanted = request.Days.Distinct().Order().Select(day =>
        {
            var start = day.ToDateTime(request.Start, DateTimeKind.Utc);
            var end = day.ToDateTime(request.End, DateTimeKind.Utc);
            return (Day: day, Start: start, End: end > start ? end : end.AddDays(1));
        }).ToList();

        // Kişinin (bütün şubelerdeki) dolu saatleri; yeni eklenenler de listeye girer.
        var busy = new List<(DateTime Start, DateTime End)>();
        if (request.UserId is { } uid)
        {
            var (from, to) = (wanted[0].Start, wanted[^1].End);
            busy.AddRange((await db.Shifts
                    .Where(s => s.UserId == uid && s.StartTime < to && s.EndTime > from)
                    .Select(s => new { s.StartTime, s.EndTime })
                    .ToListAsync(ct))
                .Select(s => (s.StartTime, s.EndTime)));
        }

        var created = new List<(DateOnly Day, ShiftEntity Shift)>();
        var skipped = new List<DateOnly>();
        foreach (var (day, start, end) in wanted)
        {
            if (request.UserId is not null)
            {
                if (busy.Any(b => b.Start < end && b.End > start))
                {
                    skipped.Add(day);
                    continue;
                }
                busy.Add((start, end));
            }
            created.Add((day, new ShiftEntity
            {
                BranchId = request.BranchId,
                PositionId = request.PositionId,
                UserId = request.UserId,
                StartTime = start,
                EndTime = end,
                Notes = request.Notes,
                Status = Shift.Domain.Entities.ShiftStatus.Draft
            }));
        }
        if (created.Count == 0)
            throw new InvalidOperationException("Bu kişinin seçtiğin günlerin hepsinde bu saatlerde vardiyası var.");

        // Kayıttan önce: hepsi birlikte hesaba katılır.
        IReadOnlyList<string> warnings = request.UserId is { } id
            ? (await rules.WarningsAsync(id,
                created.Select(c => new PlannedShift(Guid.NewGuid(), c.Shift.StartTime, c.Shift.EndTime)).ToList(), ct))
                .Distinct().ToList()
            : [];

        db.Shifts.AddRange(created.Select(c => c.Shift));
        await db.SaveChangesAsync(ct);

        return new CreateShiftDaysResult(
            created.Select(c => new CreatedShiftDay(c.Shift.Id, c.Day)).ToList(), skipped, warnings);
    }
}
