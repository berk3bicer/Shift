using System.Text.Json.Serialization;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Breaks;

// Personelin kendi molası; kimlik token'dan. Uçlardan yalnız Manual ("Düğmeler") ve Request
// ("Kodu okutamıyorum") gelir. QR ile mola yalnız okutmadan geçer: Code orada dolar.
// BreakTypeId boşsa tek etkin tür seçilir; birden çok tür varken zorunlu.
public record StartBreakCommand(ClockMethod Method, string? Note = null, Guid? BreakTypeId = null) : IRequest<BreakResult>
{
    [JsonIgnore]
    public ClockQrSource? Code { get; init; }
}

public record EndBreakCommand(ClockMethod Method, string? Note = null) : IRequest<BreakResult>
{
    [JsonIgnore]
    public ClockQrSource? Code { get; init; }
}

// Yanıtsız mola isteğinden vazgeçme.
public record CancelBreakRequestCommand : IRequest;

// Waiting: onay bekliyor, mola henüz başlamadı. BreakMinutes yalnız dönüşte.
public record BreakResult(Guid BreakId, DateTime? StartTime, DateTime? EndTime, bool Waiting, bool EndPending, int? BreakMinutes = null);

public class StartBreakValidator : AbstractValidator<StartBreakCommand>
{
    public StartBreakValidator()
    {
        RuleFor(x => x.Method).Must((x, m) => x.Code is not null || ClockRequests.IsCodeless(m)).WithMessage("Geçersiz yöntem.");
        RuleFor(x => x.Note).MaximumLength(ClockRequests.NoteLength)
            .WithMessage($"Not en fazla {ClockRequests.NoteLength} karakter olabilir.");
    }
}

public class EndBreakValidator : AbstractValidator<EndBreakCommand>
{
    public EndBreakValidator()
    {
        RuleFor(x => x.Method).Must((x, m) => x.Code is not null || ClockRequests.IsCodeless(m)).WithMessage("Geçersiz yöntem.");
        RuleFor(x => x.Note).MaximumLength(ClockRequests.NoteLength)
            .WithMessage($"Not en fazla {ClockRequests.NoteLength} karakter olabilir.");
    }
}

internal static class MyBreak
{
    // Kişinin açık giriş kaydı ve (varsa) bekleyen ya da süren molası.
    public static async Task<(TimeClock Record, ClockBreak? Break)> FindAsync(
        IShiftDbContext db, ICurrentUserProvider currentUser, CancellationToken ct)
    {
        var userId = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var record = await db.TimeClocks.FirstOrDefaultAsync(t => t.UserId == userId && t.CheckOutTime == null, ct)
            ?? throw new InvalidOperationException("Açık bir giriş kaydın yok. Önce giriş yapmalısın.");
        var current = await db.ClockBreaks.FirstOrDefaultAsync(
            b => b.TimeClockId == record.Id && b.EndTime == null && b.RejectedAt == null, ct);
        return (record, current);
    }
}

public class StartBreakHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<StartBreakCommand, BreakResult>
{
    public async Task<BreakResult> Handle(StartBreakCommand request, CancellationToken ct)
    {
        var (record, current) = await MyBreak.FindAsync(db, currentUser, ct);
        var settings = await db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (!(settings?.TrackBreaks ?? true))
            throw new InvalidOperationException("Bu işletmede mola kaydı kapalı.");
        if (request.Code is null && request.Method == ClockMethod.Manual && (settings?.RequireQrClock ?? true))
            throw new InvalidOperationException("Molaya çıkmak için şubedeki QR kodu okutmalısın.");
        if (current?.StartTime is not null) throw new InvalidOperationException("Zaten moladasın.");

        var now = BusinessTime.Now();
        if (current is not null)
        {
            // Yanıt beklerken kodu okutan beklemez: aynı istek hemen başlar.
            if (request.Code is null) throw new InvalidOperationException("Bekleyen bir mola isteğin var.");
            // Kodu okuturken yeni tür seçildiyse o geçerli.
            if (request.BreakTypeId is not null) BreakPick.Copy(current, await BreakPick.FindAsync(db, request.BreakTypeId, ct));
            current.StartTime = now;
            current.StartMethod = request.Method;
            current.StartCodeUserId = request.Code.OpenedBy;
            current.UpdatedAt = record.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            return new(current.Id, now, null, false, false);
        }
        var type = await BreakPick.FindAsync(db, request.BreakTypeId, ct);
        var waits = request.Code is null && await ClockRequests.BreakWaitsAsync(db, record.UserId, [record.BranchId], ct);
        var rest = new ClockBreak
        {
            TimeClockId = record.Id, UserId = record.UserId, StartMethod = request.Method, StartCodeUserId = request.Code?.OpenedBy,
            RequestedAt = waits ? now : null, StartTime = waits ? null : now,
            RequestNote = ClockRequests.Join(null, request.Note)
        };
        BreakPick.Copy(rest, type);
        db.ClockBreaks.Add(rest);
        if (waits)
            await ClockRequests.ApproversAsync(db, record, NotificationType.BreakRequested,
                $"molaya çıkmak istiyor: {type.Name}, {type.Minutes} dk. Saat {now:HH:mm}.", request.Note, ct);
        record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return new(rest.Id, rest.StartTime, null, waits, false);
    }
}

public class EndBreakHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<EndBreakCommand, BreakResult>
{
    public async Task<BreakResult> Handle(EndBreakCommand request, CancellationToken ct)
    {
        // Mola kaydı sonradan kapatılmış olsa da süren mola bitirilebilir.
        var (record, rest) = await MyBreak.FindAsync(db, currentUser, ct);
        if (request.Code is null && request.Method == ClockMethod.Manual
            && ((await db.OvertimeSettings.FirstOrDefaultAsync(ct))?.RequireQrClock ?? true))
            throw new InvalidOperationException("Moladan dönmek için şubedeki QR kodu okutmalısın.");
        if (rest?.StartTime is not { } start)
            throw new InvalidOperationException(rest is null ? "Molada değilsin." : "Mola isteğin henüz onaylanmadı.");

        // Süre basıldığı an biter; kodsuz dönüş ayrıca onaylanır ya da saati düzeltilir.
        var now = BusinessTime.Now();
        var minutes = (int)(now - start).TotalMinutes;
        rest.EndTime = now;
        rest.EndMethod = request.Method;
        rest.EndCodeUserId = request.Code?.OpenedBy;
        rest.EndPending = request.Code is null && await ClockRequests.NeedsApprovalAsync(db, record.UserId, ct);
        rest.RequestNote = ClockRequests.Join(rest.RequestNote, request.Note);
        rest.UpdatedAt = record.UpdatedAt = DateTime.UtcNow;
        if (rest.EndPending)
            await ClockRequests.ApproversAsync(db, record, NotificationType.BreakRequested,
                $"moladan döndü, saat {now:HH:mm}. Molası {LateLeave.Duration(minutes)} sürdü. Onayını bekliyor.", request.Note, ct);
        await db.SaveChangesAsync(ct);
        return new(rest.Id, start, now, false, rest.EndPending, minutes);
    }
}

public class CancelBreakRequestHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<CancelBreakRequestCommand>
{
    public async Task Handle(CancelBreakRequestCommand request, CancellationToken ct)
    {
        var (record, rest) = await MyBreak.FindAsync(db, currentUser, ct);
        if (rest is null || rest.StartTime is not null)
            throw new InvalidOperationException("Bekleyen mola isteğin yok; yanıtlanmış olabilir.");
        db.ClockBreaks.Remove(rest);
        record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }
}
