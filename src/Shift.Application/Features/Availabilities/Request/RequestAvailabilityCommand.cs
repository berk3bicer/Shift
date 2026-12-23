using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Availabilities.Request;

// Personel müsait OLMADIĞI saatleri bildirir; yönetici onaylayana kadar çizelgeyi etkilemez.
// Kimlik token'dan gelir. Aynı saat birden çok gün için tek seferde gönderilebilir.
public record RequestAvailabilityCommand(
    IReadOnlyList<DayOfWeek> Days,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Reason
) : IRequest<RequestAvailabilityResult>;

public record RequestAvailabilityResult(IReadOnlyList<Guid> AvailabilityIds);

public class RequestAvailabilityValidator : AbstractValidator<RequestAvailabilityCommand>
{
    public RequestAvailabilityValidator()
    {
        RuleFor(x => x.Days).NotEmpty().WithMessage("En az bir gün seç.");
        RuleForEach(x => x.Days).IsInEnum();
        RuleFor(x => x.EndTime).GreaterThan(x => x.StartTime)
            .WithMessage("Bitiş saati başlangıç saatinden sonra olmalı.");
        RuleFor(x => x.Reason).MaximumLength(200);
    }
}

public class RequestAvailabilityHandler : IRequestHandler<RequestAvailabilityCommand, RequestAvailabilityResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public RequestAvailabilityHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<RequestAvailabilityResult> Handle(RequestAvailabilityCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var days = request.Days.Distinct().ToList();

        // Aynı saat zaten kayıtlıysa ya da onay bekliyorsa kuyruğa ikinci kez düşmesin.
        var covered = await _db.Availabilities
            .Where(a => a.UserId == userId && a.Status != AvailabilityStatus.Rejected && days.Contains(a.DayOfWeek)
                     && a.StartTime <= request.StartTime && a.EndTime >= request.EndTime)
            .FirstOrDefaultAsync(ct);
        if (covered is not null)
            throw new InvalidOperationException(covered.Status == AvailabilityStatus.Pending
                ? $"{AvailabilityText.Slot(covered)} için talebin zaten onay bekliyor."
                : $"{AvailabilityText.Slot(covered)} zaten müsait olmadığın saatlerde kayıtlı.");

        var items = days.Select(day => new Availability
        {
            UserId = userId,
            DayOfWeek = day,
            StartTime = request.StartTime,
            EndTime = request.EndTime,
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            Status = AvailabilityStatus.Pending
        }).ToList();
        _db.Availabilities.AddRange(items);

        var who = await _db.Users.Where(u => u.Id == userId).Select(u => u.FullName).FirstAsync(ct);
        var branchIds = await _db.UserBranches.Where(ub => ub.UserId == userId)
            .Select(ub => ub.BranchId).ToListAsync(ct);
        await Notifier.AddToApproversAsync(_db, branchIds, [userId], Permission.TimeOff, NotificationType.AvailabilitySubmitted,
            $"{who} müsait olmadığı saatleri bildirdi, onayın bekleniyor: {AvailabilityText.Slots(items)}.", userId, ct);

        await _db.SaveChangesAsync(ct);
        return new RequestAvailabilityResult(items.Select(a => a.Id).ToList());
    }
}
