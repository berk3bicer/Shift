using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Correct;

// Yönetici: unutulan çıkışı gir / yanlış giriş-çıkış saatini düzelt. Saatler İŞLETME duvar saati
// (puantaj listesinde görünenle aynı). Neden zorunlu; orijinal saatler denetim için saklanır.
public record CorrectTimeClockCommand(
    Guid TimeClockId,
    DateTime CheckInTime,
    DateTime? CheckOutTime,
    string Note,
    bool CanSelf = true
) : IRequest;

public class CorrectTimeClockValidator : AbstractValidator<CorrectTimeClockCommand>
{
    public CorrectTimeClockValidator()
    {
        RuleFor(x => x.TimeClockId).NotEmpty();
        RuleFor(x => x.Note).NotEmpty().MaximumLength(300)
            .WithMessage("Düzeltme nedenini yazın (en fazla 300 karakter).");
        RuleFor(x => x).Must(x => ClockTimes.InOrder(x.CheckInTime, x.CheckOutTime))
            .WithMessage("Çıkış saati girişten sonra olmalı.");
        RuleFor(x => x).Must(x => ClockTimes.WithinDay(x.CheckInTime, x.CheckOutTime))
            .WithMessage("Bir kayıt 24 saatten uzun olamaz.");
    }
}

public class CorrectTimeClockHandler : IRequestHandler<CorrectTimeClockCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public CorrectTimeClockHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(CorrectTimeClockCommand request, CancellationToken ct)
    {
        var record = await _db.TimeClocks.FirstOrDefaultAsync(t => t.Id == request.TimeClockId, ct)
            ?? throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");
        if (!request.CanSelf && record.UserId == _currentUser.GetUserId())
            throw new Shift.Application.Common.Exceptions.ForbiddenAccessException("Kendi kaydını düzeltemezsin; işletme sahibi yapmalı.");

        var checkIn = ClockTimes.Wall(request.CheckInTime);
        DateTime? checkOut = request.CheckOutTime is { } co ? ClockTimes.Wall(co) : null;
        ClockTimes.EnsureNotFuture(checkIn, checkOut);

        // Eski VE yeni tarihin dönemi kapalıysa değişiklik bordroyu sessizce bozar.
        await PayrollWeek.EnsureEditableAsync(_db, record.UserId,
            new[] { DateOnly.FromDateTime(record.CheckInTime), DateOnly.FromDateTime(checkIn) }, ct);

        // Açık kayıt kalmalıysa (çıkış verilmedi) kişinin başka açık kaydı olamaz.
        if (checkOut is null && record.CheckOutTime is not null
            && await _db.TimeClocks.AnyAsync(t => t.UserId == record.UserId && t.Id != record.Id && t.CheckOutTime == null, ct))
            throw new InvalidOperationException("Kişinin zaten başka açık kaydı var.");
        await ClockTimes.EnsureFreeAsync(_db, record.UserId, record.Id, checkIn, checkOut, ct);

        // Molalar kaydın içinde kalmalı; çıkış yazılınca yanıtsız istek düşer, bekleyen dönüş onayı yerinde kalır.
        var breaks = await _db.ClockBreaks.Where(b => b.TimeClockId == record.Id && b.RejectedAt == null).ToListAsync(ct);
        if (checkOut is not null && breaks.Any(b => b.StartTime != null && b.EndTime == null))
            throw new InvalidOperationException("Moladan dönüşü yazılmamış. Önce mola saatini düzelt.");
        if (breaks.Any(b => b.StartTime is { } s && (ClockTimes.Minute(s) < ClockTimes.Minute(checkIn)
                || (checkOut is { } o && ClockTimes.Minute(b.EndTime ?? s) > o))))
            throw new InvalidOperationException("Bu kaydın molası yeni saatlerin dışında kalıyor. Önce molayı düzelt.");
        if (checkOut is not null) _db.ClockBreaks.RemoveRange(breaks.Where(b => b.StartTime == null));

        var before = ((DateTime?)record.CheckInTime, record.CheckOutTime);
        // İlk düzeltmede orijinali sakla (sonraki düzeltmeler orijinali ezmez).
        if (record.CorrectedAt is null)
        {
            record.OriginalCheckInTime = record.CheckInTime;
            record.OriginalCheckOutTime = record.CheckOutTime;
        }
        // Giriş başka güne/vardiyaya taşındıysa vardiya eşleşmesi yenilenir.
        var shiftId = record.ShiftId;
        await ClockTimes.MatchShiftAsync(_db, record, checkIn, ct);
        // Çıkışı yönetici yazdıysa geç çıkış da karara bağlanmıştır. Çıkışa dokunmadıysa (form saniyeyi
        // bilmez) karar yerinde kalır: girişi düzeltmek fazla süreyi onaylamak değildir.
        var sameOut = record.CheckOutTime?.ToString("yyyy-MM-dd HH:mm") == checkOut?.ToString("yyyy-MM-dd HH:mm");
        // Unutulan çıkışı yönetici girdiyse kaynağı da odur.
        if (checkOut is null) record.CheckOutMethod = null;
        else if (record.CheckOutTime is null) record.CheckOutMethod = ClockMethod.Added;
        record.CheckInTime = checkIn;
        record.CheckOutTime = checkOut;
        if (!sameOut) LateLeave.Clear(record);
        else if (record.LateLeaveFrom is not null && record.ShiftId != shiftId) await LateLeave.CheckAsync(_db, record, ct);
        // Saati yönetici yazdı: kodsuz giriş ya da çıkış ayrıca onay beklemez.
        record.CheckInPending = record.CheckOutPending = false;
        record.CorrectedByUserId = _currentUser.GetUserId();
        record.CorrectedAt = DateTime.UtcNow;
        record.CorrectionNote = request.Note.Trim();
        record.UpdatedAt = DateTime.UtcNow;
        ClockHistory.Add(_db, _currentUser, record, TimeClockChangeKind.Corrected,
            before, (checkIn, checkOut), record.CorrectionNote);
        Notifier.Add(_db, record.UserId, NotificationType.ClockCorrected,
            $"{checkIn:dd.MM} tarihli puantaj kaydın düzeltildi: {record.CorrectionNote}", record.Id, branchId: record.BranchId);
        await _db.SaveChangesAsync(ct);
    }
}
