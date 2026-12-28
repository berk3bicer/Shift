using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Breaks;

// Karar bekleyen molaya karar. İstek onaylanırsa mola O AN başlar; ret nedeni isteğe bağlıdır.
// Moladan dönüş reddedilmez: onaylanır ya da saati düzeltilir (SaveClockBreakCommand).
// Deduct: yalnız bu mola düşülsün mü (boşsa türdeki gibi).
public record DecideClockBreakCommand(Guid BreakId, bool Approve, string? Note = null, bool? Deduct = null) : IRequest;

public class DecideClockBreakValidator : AbstractValidator<DecideClockBreakCommand>
{
    public DecideClockBreakValidator()
    {
        RuleFor(x => x.BreakId).NotEmpty();
        RuleFor(x => x.Note).MaximumLength(300).WithMessage("Neden en fazla 300 karakter olabilir.");
    }
}

public class DecideClockBreakHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<DecideClockBreakCommand>
{
    public async Task Handle(DecideClockBreakCommand request, CancellationToken ct)
    {
        const string Decided = "Bu mola onay beklemiyor; başka biri karar vermiş olabilir.";
        // İstek geri çekilmiş ya da başkası karar vermiş olabilir.
        var rest = await db.ClockBreaks.FirstOrDefaultAsync(b => b.Id == request.BreakId, ct)
            ?? throw new KeyNotFoundException("Bu istek geri alınmış.");
        var record = await db.TimeClocks.FirstOrDefaultAsync(t => t.Id == rest.TimeClockId, ct)
            ?? throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");
        var waiting = rest.StartTime is null && rest.RejectedAt is null;
        if (!waiting && !rest.EndPending) throw new InvalidOperationException(Decided);
        await PayrollWeek.EnsureEditableAsync(db, record.UserId, [DateOnly.FromDateTime(record.CheckInTime)], ct);

        string message;
        if (waiting && request.Approve)
        {
            if (record.CheckOutTime is not null)
                throw new InvalidOperationException("Kişi çıkış yapmış; mola başlatılamaz.");
            var now = BusinessTime.Now();
            rest.StartTime = now;
            message = $"Mola isteğin onaylandı, molan {now:HH:mm} itibarıyla başladı.";
        }
        else if (waiting)
        {
            rest.RejectedAt = DateTime.UtcNow;
            rest.RejectNote = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
            message = "Mola isteğin onaylanmadı." + (rest.RejectNote is null ? "" : $" Neden: {rest.RejectNote}");
        }
        else
        {
            if (!request.Approve)
                throw new InvalidOperationException("Moladan dönüş reddedilmez. Saat yanlışsa düzelt.");
            rest.EndPending = false;
            message = $"{record.CheckInTime:dd.MM} tarihli moladan dönüşün onaylandı ({rest.EndTime:HH:mm}).";
        }
        if (request.Approve) BreakPick.Override(rest, request.Deduct);
        rest.DecidedByUserId = currentUser.GetUserId();
        rest.UpdatedAt = record.UpdatedAt = DateTime.UtcNow;
        Notifier.Add(db, record.UserId, NotificationType.BreakDecided, message, record.Id, branchId: record.BranchId);
        await db.SaveChangesAsync(ct);
    }
}
