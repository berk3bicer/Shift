using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Breaks;

// Yönetici: molayı elle ekle (BreakId boş) ya da düzelt. Saatler işletme duvar saati, neden zorunlu.
// Bekleyen isteğe saat yazılırsa istek molaya dönüşür. Dönüş onayı bekliyorsa kalkar.
public record SaveClockBreakCommand(
    Guid? TimeClockId,
    Guid? BreakId,
    DateTime StartTime,
    DateTime? EndTime,
    string Note,
    bool CanSelf = true,
    Guid? BreakTypeId = null,   // eklerken tek tür yoksa zorunlu; düzeltirken boşsa eskisi kalır
    bool? Deduct = null
) : IRequest<Guid>;

public record DeleteClockBreakCommand(Guid BreakId, string Note, bool CanSelf = true) : IRequest;

public class SaveClockBreakValidator : AbstractValidator<SaveClockBreakCommand>
{
    public SaveClockBreakValidator()
    {
        RuleFor(x => x.Note).NotEmpty().MaximumLength(300)
            .WithMessage("Nedenini yaz (en fazla 300 karakter).");
        RuleFor(x => x).Must(x => x.EndTime is null || x.EndTime > x.StartTime)
            .WithMessage("Mola bitişi başlangıçtan sonra olmalı.");
    }
}

public class DeleteClockBreakValidator : AbstractValidator<DeleteClockBreakCommand>
{
    public DeleteClockBreakValidator()
    {
        RuleFor(x => x.BreakId).NotEmpty();
        RuleFor(x => x.Note).NotEmpty().MaximumLength(300)
            .WithMessage("Nedenini yaz (en fazla 300 karakter).");
    }
}

internal static class BreakEdit
{
    // CorrectTimeClock ile aynı kural: kendi kaydını yalnız sahip değiştirir, kapalı dönem dokunulmaz.
    public static async Task<TimeClock> RecordAsync(IShiftDbContext db, ICurrentUserProvider currentUser,
        Guid? timeClockId, bool canSelf, CancellationToken ct)
    {
        var record = await db.TimeClocks.FirstOrDefaultAsync(t => t.Id == timeClockId, ct)
            ?? throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");
        if (!canSelf && record.UserId == currentUser.GetUserId())
            throw new ForbiddenAccessException("Kendi kaydını düzeltemezsin; işletme sahibi yapmalı.");
        await PayrollWeek.EnsureEditableAsync(db, record.UserId, [DateOnly.FromDateTime(record.CheckInTime)], ct);
        return record;
    }
}

public class SaveClockBreakHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<SaveClockBreakCommand, Guid>
{
    public async Task<Guid> Handle(SaveClockBreakCommand request, CancellationToken ct)
    {
        ClockBreak? rest = null;
        if (request.BreakId is { } id)
            rest = await db.ClockBreaks.FirstOrDefaultAsync(b => b.Id == id, ct)
                ?? throw new KeyNotFoundException("Mola bulunamadı.");
        var record = await BreakEdit.RecordAsync(db, currentUser, rest?.TimeClockId ?? request.TimeClockId, request.CanSelf, ct);
        if (rest?.RejectedAt is not null)
            throw new InvalidOperationException("Reddedilen mola isteği düzeltilemez. Yeni mola ekle.");

        var start = ClockTimes.Wall(request.StartTime);
        DateTime? end = request.EndTime is { } e ? ClockTimes.Wall(e) : null;
        var limit = BusinessTime.Now().AddMinutes(5);
        if (start > limit || end > limit) throw new InvalidOperationException("Mola saati gelecekte olamaz.");
        if (end is null && record.CheckOutTime is not null)
            throw new InvalidOperationException("Mola bitiş saatini yaz; yalnız kişi içerideyken boş kalır.");
        if (start < ClockTimes.Minute(record.CheckInTime) || (record.CheckOutTime is { } co && (end > co || start >= co)))
            throw new InvalidOperationException("Mola, giriş-çıkış saatlerinin içinde kalmalı.");

        var others = await db.ClockBreaks
            .Where(b => b.TimeClockId == record.Id && b.Id != request.BreakId && b.RejectedAt == null).ToListAsync(ct);
        if (end is null && others.Any(b => b.EndTime is null))
            throw new InvalidOperationException("Bu kayıtta süren ya da bekleyen bir mola var.");
        if (others.Any(b => b.StartTime is { } s && s < (end ?? DateTime.MaxValue) && (b.EndTime ?? DateTime.MaxValue) > start))
            throw new InvalidOperationException("Bu saatler başka bir molayla çakışıyor.");

        // Aynı tür gönderildiyse kopyaya dokunulmaz: tür sonradan değişmiş ya da silinmiş olabilir.
        var type = rest is null || (request.BreakTypeId is not null && request.BreakTypeId != rest.BreakTypeId)
            ? await BreakPick.FindAsync(db, request.BreakTypeId, ct) : null;

        var added = rest is null;
        var before = (rest?.StartTime, rest?.EndTime);
        if (rest is null)
        {
            rest = new ClockBreak { TimeClockId = record.Id, UserId = record.UserId, StartMethod = ClockMethod.Added };
            db.ClockBreaks.Add(rest);
        }
        else if (rest.StartTime is null) rest.DecidedByUserId = currentUser.GetUserId();

        if (end is null) rest.EndMethod = null;
        else rest.EndMethod ??= ClockMethod.Added;
        if (type is not null) BreakPick.Copy(rest, type);
        BreakPick.Override(rest, request.Deduct);
        rest.StartTime = start;
        rest.EndTime = end;
        rest.EndPending = false;
        rest.CorrectedByUserId = currentUser.GetUserId();
        rest.CorrectedAt = DateTime.UtcNow;
        rest.CorrectionNote = request.Note.Trim();
        rest.UpdatedAt = record.UpdatedAt = DateTime.UtcNow;
        ClockHistory.Add(db, currentUser, record, added ? TimeClockChangeKind.BreakAdded : TimeClockChangeKind.BreakCorrected,
            before, (start, end), rest.CorrectionNote);
        Notifier.Add(db, record.UserId, NotificationType.ClockCorrected,
            $"{record.CheckInTime:dd.MM} tarihli molan {(added ? "eklendi" : "düzeltildi")}: {start:HH:mm}"
            + (end is { } until ? $"–{until:HH:mm}" : " başlangıç") + $". Neden: {rest.CorrectionNote}", record.Id, branchId: record.BranchId);
        await db.SaveChangesAsync(ct);
        return rest.Id;
    }
}

public class DeleteClockBreakHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<DeleteClockBreakCommand>
{
    public async Task Handle(DeleteClockBreakCommand request, CancellationToken ct)
    {
        var rest = await db.ClockBreaks.FirstOrDefaultAsync(b => b.Id == request.BreakId, ct)
            ?? throw new KeyNotFoundException("Mola bulunamadı.");
        var record = await BreakEdit.RecordAsync(db, currentUser, rest.TimeClockId, request.CanSelf, ct);
        db.ClockBreaks.Remove(rest);
        ClockHistory.Add(db, currentUser, record, TimeClockChangeKind.BreakDeleted,
            from: (rest.StartTime, rest.EndTime), note: request.Note.Trim());
        record.UpdatedAt = DateTime.UtcNow;
        Notifier.Add(db, record.UserId, NotificationType.ClockCorrected,
            $"{record.CheckInTime:dd.MM} tarihli molan silindi. Neden: {request.Note.Trim()}", record.Id, branchId: record.BranchId);
        await db.SaveChangesAsync(ct);
    }
}
