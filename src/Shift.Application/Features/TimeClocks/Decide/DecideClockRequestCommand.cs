using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Decide;

// Kod okutulmadan yapılan giriş/çıkışa karar. Onay saati olduğu gibi kabul eder; saat yanlışsa
// CorrectTimeClockCommand düzeltir ve onay yerine geçer. Ret yalnız girişe verilir: kişi gelmemiştir.
public record DecideClockRequestCommand(Guid TimeClockId, bool Approve, string? Note = null) : IRequest;

public class DecideClockRequestValidator : AbstractValidator<DecideClockRequestCommand>
{
    public DecideClockRequestValidator()
    {
        RuleFor(x => x.TimeClockId).NotEmpty();
        RuleFor(x => x.Note).NotEmpty().When(x => !x.Approve).WithMessage("Reddetme nedenini yaz.");
        RuleFor(x => x.Note).MaximumLength(300).WithMessage("Neden en fazla 300 karakter olabilir.");
    }
}

public class DecideClockRequestHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<DecideClockRequestCommand>
{
    public async Task Handle(DecideClockRequestCommand request, CancellationToken ct)
    {
        var record = await db.TimeClocks.FirstOrDefaultAsync(t => t.Id == request.TimeClockId, ct)
            ?? throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");
        if (!record.CheckInPending && !record.CheckOutPending)
            throw new InvalidOperationException("Bu kayıt onay beklemiyor; başka biri karar vermiş olabilir.");
        await PayrollWeek.EnsureEditableAsync(db, record.UserId, [DateOnly.FromDateTime(record.CheckInTime)], ct);

        var day = $"{record.CheckInTime:dd.MM}";
        if (request.Approve)
        {
            var what = record is { CheckInPending: true, CheckOutPending: true } ? $"{record.CheckInTime:HH:mm} girişin ve {record.CheckOutTime:HH:mm} çıkışın"
                : record.CheckInPending ? $"{record.CheckInTime:HH:mm} girişin" : $"{record.CheckOutTime:HH:mm} çıkışın";
            record.CheckInPending = record.CheckOutPending = false;
            Notifier.Add(db, record.UserId, NotificationType.ClockRequestDecided, $"{day} {what} onaylandı.", record.Id);
        }
        else
        {
            if (!record.CheckInPending)
                throw new InvalidOperationException("Girişi onaylı kaydın çıkışı reddedilmez. Çıkış saati yanlışsa düzelt.");
            record.CheckInPending = record.CheckOutPending = false;
            record.RejectedAt = DateTime.UtcNow;
            record.RejectedByUserId = currentUser.GetUserId();
            record.RejectNote = request.Note!.Trim();
            Notifier.Add(db, record.UserId, NotificationType.ClockRequestDecided,
                $"{day} {record.CheckInTime:HH:mm} girişin onaylanmadı, saatlerine sayılmayacak. Neden: {record.RejectNote}", record.Id);
        }
        record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }
}
