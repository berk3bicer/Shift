using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Add;

// Yönetici: hiç yazılmamış girişi sonradan ekler (telefonu yoktu, internet kesikti). Saatler işletme
// duvar saatidir, neden zorunludur, kişiye bildirim gider. Çıkış boşsa kişi hâlâ içeridedir.
public record AddTimeClockCommand(
    Guid UserId,
    Guid BranchId,
    DateTime CheckInTime,
    DateTime? CheckOutTime,
    string Note
) : IRequest<Guid>;

public class AddTimeClockValidator : AbstractValidator<AddTimeClockCommand>
{
    public AddTimeClockValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithMessage("Kişiyi seç.");
        RuleFor(x => x.BranchId).NotEmpty().WithMessage("Şube belirtilmeli.");
        RuleFor(x => x.Note).NotEmpty().MaximumLength(300)
            .WithMessage("Neden eklediğini yaz (en fazla 300 karakter).");
        RuleFor(x => x).Must(x => ClockTimes.InOrder(x.CheckInTime, x.CheckOutTime))
            .WithMessage("Çıkış saati girişten sonra olmalı.");
        RuleFor(x => x).Must(x => ClockTimes.WithinDay(x.CheckInTime, x.CheckOutTime))
            .WithMessage("Bir kayıt 24 saatten uzun olamaz.");
    }
}

public class AddTimeClockHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<AddTimeClockCommand, Guid>
{
    public async Task<Guid> Handle(AddTimeClockCommand request, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId && u.ErasedAt == null, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        if (!await db.Branches.AnyAsync(b => b.Id == request.BranchId, ct))
            throw new KeyNotFoundException("Şube bulunamadı.");

        var checkIn = ClockTimes.Wall(request.CheckInTime);
        DateTime? checkOut = request.CheckOutTime is { } co ? ClockTimes.Wall(co) : null;
        ClockTimes.EnsureNotFuture(checkIn, checkOut);
        if (checkOut is null && (user.HasLeft() || checkIn < BusinessTime.Now().AddHours(-24)))
            throw new InvalidOperationException("Çıkış saatini de yaz; çıkış yalnız kişi hâlâ içerideyse boş kalır.");

        await PayrollWeek.EnsureEditableAsync(db, user.Id, [DateOnly.FromDateTime(checkIn)], ct);
        await ClockTimes.EnsureFreeAsync(db, user.Id, null, checkIn, checkOut, ct);

        var record = new TimeClock
        {
            UserId = user.Id,
            BranchId = request.BranchId,
            CheckInTime = checkIn,
            CheckOutTime = checkOut,
            Method = ClockMethod.Added,
            CheckOutMethod = checkOut is null ? null : ClockMethod.Added,
            CorrectedByUserId = currentUser.GetUserId(),
            CorrectedAt = DateTime.UtcNow,
            CorrectionNote = request.Note.Trim()
        };
        await ClockTimes.MatchShiftAsync(db, record, checkIn, ct);
        db.TimeClocks.Add(record);
        ClockHistory.Add(db, currentUser, record, TimeClockChangeKind.Added,
            to: (checkIn, checkOut), note: record.CorrectionNote);

        Notifier.Add(db, user.Id, NotificationType.ClockCorrected,
            $"Puantajına kayıt eklendi: {checkIn:dd.MM} {checkIn:HH:mm}" + (checkOut is { } o ? $"–{o:HH:mm}" : " giriş") + $". Neden: {record.CorrectionNote}", record.Id, branchId: record.BranchId);
        await db.SaveChangesAsync(ct);
        return record.Id;
    }
}
