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
        RuleFor(x => x).Must(x => x.CheckOutTime is null || x.CheckOutTime > x.CheckInTime)
            .WithMessage("Çıkış saati girişten sonra olmalı.");
        RuleFor(x => x).Must(x => x.CheckOutTime is null || (x.CheckOutTime.Value - x.CheckInTime).TotalHours <= 24)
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

        var checkIn = DateTime.SpecifyKind(request.CheckInTime, DateTimeKind.Utc);
        DateTime? checkOut = request.CheckOutTime is { } co ? DateTime.SpecifyKind(co, DateTimeKind.Utc) : null;

        if (checkOut is { } cof && cof > BusinessTime.Now().AddMinutes(5))
            throw new InvalidOperationException("Çıkış saati gelecekte olamaz.");
        if (checkIn > BusinessTime.Now().AddMinutes(5))
            throw new InvalidOperationException("Giriş saati gelecekte olamaz.");

        // Eski VE yeni tarihin dönemi kapalıysa değişiklik bordroyu sessizce bozar.
        await PayrollWeek.EnsureEditableAsync(_db, record.UserId,
            new[] { DateOnly.FromDateTime(record.CheckInTime), DateOnly.FromDateTime(checkIn) }, ct);

        // Açık kayıt kalmalıysa (çıkış verilmedi) kişinin başka açık kaydı olamaz.
        if (checkOut is null && record.CheckOutTime is not null
            && await _db.TimeClocks.AnyAsync(t => t.UserId == record.UserId && t.Id != record.Id && t.CheckOutTime == null, ct))
            throw new InvalidOperationException("Kişinin zaten başka açık kaydı var.");

        // Aynı kişinin başka kaydıyla çakışma.
        var end = checkOut ?? DateTime.MaxValue;
        var overlaps = await _db.TimeClocks.AnyAsync(t => t.UserId == record.UserId && t.Id != record.Id
            && t.CheckInTime < end && (t.CheckOutTime ?? DateTime.MaxValue) > checkIn, ct);
        if (overlaps)
            throw new InvalidOperationException("Bu saatler kişinin başka bir puantaj kaydıyla çakışıyor.");

        // İlk düzeltmede orijinali sakla (sonraki düzeltmeler orijinali ezmez).
        if (record.CorrectedAt is null)
        {
            record.OriginalCheckInTime = record.CheckInTime;
            record.OriginalCheckOutTime = record.CheckOutTime;
        }
        // Giriş başka güne/vardiyaya taşındıysa vardiya eşleşmesini yenile; eski vardiyaya verilmiş
        // geç/erken onayı yeni vardiyaya taşınmaz.
        var graceMin = (await _db.OvertimeSettings.FirstOrDefaultAsync(ct))?.LateGraceMinutes ?? 5;
        var (matched, isReturn) = await ShiftMatcher.FindAsync(
            _db, record.UserId, record.BranchId, checkIn, record.Id, ct);
        if (matched?.Id != record.ShiftId)
        {
            record.LateApproved = false;
            record.EarlyLeaveApproved = false;
        }
        record.ShiftId = matched?.Id;
        record.IsLate = matched is not null && !isReturn && checkIn > matched.StartTime.AddMinutes(graceMin);
        record.CheckInTime = checkIn;
        record.CheckOutTime = checkOut;
        record.CorrectedByUserId = _currentUser.GetUserId();
        record.CorrectedAt = DateTime.UtcNow;
        record.CorrectionNote = request.Note.Trim();
        record.UpdatedAt = DateTime.UtcNow;
        Notifier.Add(_db, record.UserId, NotificationType.ClockCorrected,
            $"{checkIn:dd.MM} tarihli puantaj kaydın düzeltildi: {record.CorrectionNote}", record.Id);
        await _db.SaveChangesAsync(ct);
    }
}
