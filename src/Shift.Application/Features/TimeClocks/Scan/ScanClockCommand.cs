using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Scan;

// QR okutma: dışarıdaysa GİRİŞ, moladaysa DÖNÜŞ, içerideyse niyet: "out" ya da "break". İçerideyken
// niyet verilmezse (mola kaydı açıksa) hiçbir şey yazılmaz: "choose" + bilet döner, seçim biletle gelir.
// BreakTypeId yalnız "break" niyetinde okunur.
public record ScanClockCommand(Guid BranchId, string? Token = null, string? Action = null, string? Ticket = null,
    Guid? BreakTypeId = null) : IRequest<ScanClockResult>;

// Action: "in" | "out" | "break" | "back" | "choose"
public record ScanClockResult(string Action, DateTime At, bool IsLate, int? LateLeaveMinutes = null,
    int? BreakMinutes = null, string? Ticket = null);

public class ScanClockValidator : AbstractValidator<ScanClockCommand>
{
    public ScanClockValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty().WithMessage("Şube belirtilmeli.");
        RuleFor(x => x.Action).Must(a => a is null or "out" or "break" or "back").WithMessage("Geçersiz işlem.");
        RuleFor(x => x).Must(x => x.Ticket is null ? !string.IsNullOrEmpty(x.Token) : x.Action is "out" or "break")
            .WithMessage("Kodu yeniden okut.");
    }
}

public class ScanClockHandler : IRequestHandler<ScanClockCommand, ScanClockResult>
{
    private const string Expired = "Süre doldu. Kodu yeniden okut.";

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IClockQrService _qr;
    private readonly IMediator _mediator;

    public ScanClockHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IClockQrService qr, IMediator mediator)
    {
        _db = db;
        _currentUser = currentUser;
        _qr = qr;
        _mediator = mediator;
    }

    public async Task<ScanClockResult> Handle(ScanClockCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        // QR 40 sn geçerli; sayfa yenileme/çift okutma aynı kodla ters işlem yapmasın:
        // son işlemden (giriş, çıkış, mola) 30 sn geçmeden yeni tarama kabul edilmez.
        var now = Shift.Application.Common.Services.BusinessTime.Now();
        var last = await _db.TimeClocks.Where(t => t.UserId == userId)
            .OrderByDescending(t => t.CheckOutTime ?? t.CheckInTime)
            .Select(t => t.CheckOutTime ?? t.CheckInTime).FirstOrDefaultAsync(ct);
        var lastBreak = await _db.ClockBreaks
            .Where(b => b.UserId == userId && b.StartTime != null && _db.TimeClocks.Any(t => t.Id == b.TimeClockId))
            .OrderByDescending(b => b.EndTime ?? b.StartTime)
            .Select(b => b.EndTime ?? b.StartTime).FirstOrDefaultAsync(ct);
        if (lastBreak > last) last = lastBreak.Value;
        if (last != default && (now - last).TotalSeconds < 30)
            throw new InvalidOperationException("Az önce işlem yaptın. Yarım dakika sonra tekrar dene.");

        var open = await _db.TimeClocks
            .FirstOrDefaultAsync(t => t.UserId == userId && t.CheckOutTime == null, ct);

        ClockQrSource code;
        if (request.Ticket is not null)
        {
            var pass = _qr.ReadTicket(userId, request.BranchId, request.Ticket);
            if (pass is null || open is null || open.Id != pass.RecordId || open.BranchId != request.BranchId || State(open) != pass.State)
                throw new InvalidOperationException(Expired);
            code = new(pass.OpenedBy);
        }
        else if (open is null)
        {
            if (request.Action is not null)
                throw new InvalidOperationException("Giriş kaydın yok. Önce giriş için kodu okut.");
            var i = await _mediator.Send(new ClockInCommand(request.BranchId, ClockMethod.QR, request.Token), ct);
            return new ScanClockResult("in", i.CheckInTime, i.IsLate);
        }
        else
        {
            // Başka şubenin kodunu okutarak çıkış yapılamaz.
            if (open.BranchId != request.BranchId)
                throw new InvalidOperationException("Açık girişin başka bir şubede. Oradaki kodu okut.");
            code = _qr.Read(request.BranchId, request.Token)
                ?? throw new InvalidOperationException("QR kodunun süresi doldu. Ekrandaki güncel kodu okut.");
        }

        var onBreak = await _db.ClockBreaks.AnyAsync(b => b.TimeClockId == open.Id && b.StartTime != null && b.EndTime == null, ct);
        var action = request.Action;
        if (onBreak && action == "break") throw new InvalidOperationException("Zaten moladasın.");
        if (!onBreak && action == "back") throw new InvalidOperationException("Molada değilsin.");
        if (onBreak) action ??= "back";
        else if (action is null)
        {
            var track = (await _db.OvertimeSettings.FirstOrDefaultAsync(ct))?.TrackBreaks ?? true;
            if (track)
                return new ScanClockResult("choose", now, false,
                    Ticket: _qr.IssueTicket(userId, open.BranchId, open.Id, State(open), code.OpenedBy));
            action = "out";
        }

        var method = code.OpenedBy is null ? ClockMethod.Screen : ClockMethod.QR;
        switch (action)
        {
            case "back":
                var back = await _mediator.Send(new EndBreakCommand(method) { Code = code }, ct);
                return new ScanClockResult("back", back.EndTime!.Value, false, BreakMinutes: back.BreakMinutes);
            case "break":
                var rest = await _mediator.Send(new StartBreakCommand(method, BreakTypeId: request.BreakTypeId) { Code = code }, ct);
                return new ScanClockResult("break", rest.StartTime!.Value, false);
            default:
                var o = await _mediator.Send(new ClockOutCommand { Code = code }, ct);
                return new ScanClockResult("out", o.CheckOutTime, false, o.LateLeaveMinutes);
        }
    }

    // Kayıtta her işlem UpdatedAt'i yeniler; bilet o anki hâline yazılır.
    private static long State(TimeClock record) => record.UpdatedAt?.Ticks ?? 0;
}
