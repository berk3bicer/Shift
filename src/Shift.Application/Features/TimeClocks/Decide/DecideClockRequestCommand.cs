using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Decide;

// Karar bekleyen kayda karar: kod okutulmadan yapılan giriş/çıkış ve geç çıkış. Onay saatleri olduğu gibi
// kabul eder, geç çıkışta vardiya sonrası süre ücrete girer; saat yanlışsa CorrectTimeClockCommand düzeltir
// ve onay yerine geçer. Ret kodsuz girişte kaydı saydırmaz (kişi gelmemiştir), geç çıkışta yalnız vardiya
// sonrası süreyi ücretin dışında bırakır. Change: geç çıkışa verilmiş karar sonradan değiştiriliyor.
// Deduct yalnız çıkışla kapanan ve bu kararla onaylanan molaya uygulanır.
public record DecideClockRequestCommand(Guid TimeClockId, bool Approve, string? Note = null, bool Change = false,
    bool? Deduct = null) : IRequest;

public class DecideClockRequestValidator : AbstractValidator<DecideClockRequestCommand>
{
    public DecideClockRequestValidator()
    {
        RuleFor(x => x.TimeClockId).NotEmpty();
        RuleFor(x => x.Note).NotEmpty().When(x => !x.Approve).WithMessage("Nedenini yaz.");
        RuleFor(x => x.Note).MaximumLength(300).WithMessage("Neden en fazla 300 karakter olabilir.");
    }
}

public class DecideClockRequestHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<DecideClockRequestCommand>
{
    public async Task Handle(DecideClockRequestCommand request, CancellationToken ct)
    {
        var record = await db.TimeClocks.FirstOrDefaultAsync(t => t.Id == request.TimeClockId, ct)
            ?? throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");
        var lateLeave = record.LateLeaveFrom is not null && (record.LateLeaveApproved is null || request.Change);
        if (!record.CheckInPending && !record.CheckOutPending && !lateLeave)
            throw new InvalidOperationException("Bu kayıt onay beklemiyor; başka biri karar vermiş olabilir.");
        await PayrollWeek.EnsureEditableAsync(db, record.UserId, [DateOnly.FromDateTime(record.CheckInTime)], ct);

        var day = $"{record.CheckInTime:dd.MM}";
        var times = ((DateTime?)record.CheckInTime, record.CheckOutTime);
        if (!request.Approve && record.CheckInPending)
        {
            record.CheckInPending = record.CheckOutPending = false;
            LateLeave.Clear(record);
            record.RejectedAt = DateTime.UtcNow;
            record.RejectedByUserId = currentUser.GetUserId();
            record.RejectNote = request.Note!.Trim();
            ClockHistory.Add(db, currentUser, record, TimeClockChangeKind.RequestRejected, to: times, note: record.RejectNote);
            // Kayıt sayılmıyor: yanıtsız mola isteği silinir, süren mola kapanır, bekleyen dönüş kalmaz.
            var breaks = await db.ClockBreaks.Where(b => b.TimeClockId == record.Id && b.RejectedAt == null).ToListAsync(ct);
            db.ClockBreaks.RemoveRange(breaks.Where(b => b.StartTime == null));
            foreach (var b in breaks.Where(b => b.StartTime != null))
            {
                b.EndTime ??= record.CheckOutTime ?? Shift.Application.Common.Services.BusinessTime.Now();
                b.EndPending = false;
            }
            Notifier.Add(db, record.UserId, NotificationType.ClockRequestDecided,
                $"{day} {record.CheckInTime:HH:mm} girişin onaylanmadı, saatlerine sayılmayacak. Neden: {record.RejectNote}", record.Id, branchId: record.BranchId);
        }
        else if (!request.Approve && !lateLeave)
        {
            throw new InvalidOperationException("Girişi onaylı kaydın çıkışı reddedilmez. Çıkış saati yanlışsa düzelt.");
        }
        else
        {
            var codeless = record is { CheckInPending: true, CheckOutPending: true } ? $"{record.CheckInTime:HH:mm} girişin ve {record.CheckOutTime:HH:mm} çıkışın"
                : record.CheckInPending ? $"{record.CheckInTime:HH:mm} girişin"
                : record.CheckOutPending ? $"{record.CheckOutTime:HH:mm} çıkışın" : null;
            // Çıkışla kapanan mola aynı saattir: tek karar ikisine de yeter.
            var closedByOut = record.CheckOutPending
                ? await db.ClockBreaks.Where(b => b.TimeClockId == record.Id && b.EndPending && b.EndTime == record.CheckOutTime).ToListAsync(ct)
                : [];
            foreach (var b in closedByOut)
            {
                b.EndPending = false;
                if (request.Approve) Breaks.BreakPick.Override(b, request.Deduct);
                b.DecidedByUserId = currentUser.GetUserId();
                b.UpdatedAt = DateTime.UtcNow;
            }
            record.CheckInPending = record.CheckOutPending = false;
            // Kodsuz giriş-çıkış burada hep kabul edilir; ret yalnız vardiya sonrası süreye olabilir.
            if (codeless is not null)
                ClockHistory.Add(db, currentUser, record, TimeClockChangeKind.RequestApproved, to: times);

            var extra = "";
            if (lateLeave)
            {
                record.LateLeaveApproved = request.Approve;
                record.LateLeaveNote = request.Approve ? null : request.Note!.Trim();
                record.ApprovedByUserId = currentUser.GetUserId();
                record.ApprovedAt = DateTime.UtcNow;
                ClockHistory.Add(db, currentUser, record,
                    request.Approve ? TimeClockChangeKind.LateLeaveApproved : TimeClockChangeKind.LateLeaveRejected,
                    to: times, note: record.LateLeaveNote);
                extra = $"Vardiyandan sonraki {LateLeave.Duration(LateLeave.Minutes(record.LateLeaveFrom!.Value, record.CheckOutTime!.Value))} "
                    + (request.Approve ? "ücretine giriyor." : $"ücretine eklenmedi. Neden: {record.LateLeaveNote}");
            }
            var rest = closedByOut.Count > 0 ? "Çıkışla kapanan molan da onaylandı. " : "";
            if (codeless is not null)
                Notifier.Add(db, record.UserId, NotificationType.ClockRequestDecided, $"{day} {codeless} onaylandı. {rest}{extra}".TrimEnd(), record.Id, branchId: record.BranchId);
            else
                Notifier.Add(db, record.UserId, NotificationType.LateLeaveDecided, $"{day}: {extra}", record.Id, branchId: record.BranchId);
        }
        record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }
}
