using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Offline;

// İnternet yokken telefonda bekletilen giriş ya da çıkış; bağlantı gelince buradan yazılır ve HER ZAMAN
// onaya düşer (sahibinki dışında): o an sunucu görmedi, kod okutulduysa bile fotoğrafı başkasından
// gelmiş olabilir. Leaving false giriş, true çıkış.
// SecondsAgo: işlemin üstünden geçen süre. Telefonun saati değil farkı gelir; saati yanlış ayarlı
// telefon kaydı kaydırmasın. Kod okutulduysa saat kodun imzalı saatidir.
public record OfflineClockCommand(Guid BranchId, bool Leaving, int SecondsAgo, string? Token = null) : IRequest<OfflineClockResult>;

public record OfflineClockResult(DateTime At, bool Pending);

// Giriş ve çıkış işleyicisine: saat "şimdi" değil budur. Code null: kod okutulmadı.
public record OfflineStamp(DateTime At, ClockQrSource? Code)
{
    public ClockMethod Method => Code is null ? ClockMethod.Offline : ClockMethod.OfflineQr;
}

public class OfflineClockValidator : AbstractValidator<OfflineClockCommand>
{
    public const int MaxHours = 48;

    public OfflineClockValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty().WithMessage("Şube belirtilmeli.");
        RuleFor(x => x.SecondsAgo).GreaterThanOrEqualTo(0).WithMessage("Saat gelecekte olamaz.")
            .LessThanOrEqualTo(MaxHours * 3600).WithMessage("Üstünden iki günden fazla geçmiş. Yöneticin elle ekleyebilir.");
    }
}

public class OfflineClockHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IClockQrService qr, IMediator mediator)
    : IRequestHandler<OfflineClockCommand, OfflineClockResult>
{
    // Kodun saati telefonun söylediğinden bu kadar ayrıysa kod o an okutulmamıştır: kod okutulmamış sayılır.
    // Aynı pay, yanıtı kaybolup yeniden gönderilen işlemi de tanır.
    private static readonly TimeSpan Slack = TimeSpan.FromMinutes(2);

    public async Task<OfflineClockResult> Handle(OfflineClockCommand request, CancellationToken ct)
    {
        var me = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var utc = DateTime.UtcNow.AddSeconds(-request.SecondsAgo);
        var code = qr.ReadPast(request.BranchId, request.Token);
        if (code is not null && (code.At - utc).Duration() > Slack) code = null;
        var at = BusinessTime.FromUtc(code?.At ?? utc);

        var (from, to) = (at - Slack, at + Slack);
        var done = request.Leaving
            ? await db.TimeClocks.FirstOrDefaultAsync(t => t.UserId == me && t.CheckOutTime > from && t.CheckOutTime < to, ct)
            : await db.TimeClocks.FirstOrDefaultAsync(t => t.UserId == me && t.CheckInTime > from && t.CheckInTime < to, ct);
        if (done is not null)
            return request.Leaving ? new(done.CheckOutTime!.Value, done.CheckOutPending) : new(done.CheckInTime, done.CheckInPending);

        await PayrollWeek.EnsureEditableAsync(db, me, [DateOnly.FromDateTime(at)], ct);
        var stamp = new OfflineStamp(at, code?.Source);
        if (request.Leaving)
        {
            var branch = await db.TimeClocks.Where(t => t.UserId == me && t.CheckOutTime == null).Select(t => (Guid?)t.BranchId).FirstOrDefaultAsync(ct);
            // Başka şubenin kodu çıkışı kanıtlamaz; çıkış yine de yazılır.
            if (branch is not null && branch != request.BranchId) stamp = stamp with { Code = null };
            await mediator.Send(new ClockOutCommand { Offline = stamp }, ct);
        }
        else
        {
            if (await db.TimeClocks.AnyAsync(t => t.UserId == me && (t.CheckOutTime == null || t.CheckOutTime > at), ct))
                throw new InvalidOperationException("Bu saatte zaten giriş yapmış görünüyorsun.");
            await mediator.Send(new ClockInCommand(request.BranchId, ClockMethod.Request) { Offline = stamp }, ct);
        }
        return new(at, await ClockRequests.NeedsApprovalAsync(db, me, ct));
    }
}
