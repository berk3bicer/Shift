using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.ChangePosition;

// Personelin pozisyonunu değiştirir (null = pozisyonsuz). Yeni saat ücreti SONRAKİ
// hesaplamalara yansır; kapanmış bordro kayıtları donmuş kalır.
public record ChangeStaffPositionCommand(
    Guid UserId,
    Guid? PositionId,
    // Kişinin saat ücretini yalnız sahip değiştirebilir; pozisyon değişimi de ücreti değiştirebilir.
    bool CanSetRate = true) : IRequest;

public class ChangeStaffPositionValidator : AbstractValidator<ChangeStaffPositionCommand>
{
    public ChangeStaffPositionValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();
    }
}

public class ChangeStaffPositionHandler : IRequestHandler<ChangeStaffPositionCommand>
{
    private readonly IShiftDbContext _db;

    public ChangeStaffPositionHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(ChangeStaffPositionCommand request, CancellationToken ct)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");

        decimal? newPositionRate = null;
        if (request.PositionId is { } pid)
        {
            var position = await _db.Positions.FirstOrDefaultAsync(p => p.Id == pid, ct)
                ?? throw new InvalidOperationException("Pozisyon bulunamadı.");
            if (!position.IsActive)
                throw new InvalidOperationException("Bu pozisyon kullanımdan kaldırılmış.");
            newPositionRate = position.HourlyRate;
        }

        // Kişiye özel ücret varsa pozisyon ücreti zaten kullanılmaz → değişim serbest.
        if (!request.CanSetRate && user.HourlyRateOverride is null && user.PositionId != request.PositionId)
        {
            var currentRate = await _db.Positions.Where(p => p.Id == user.PositionId)
                .Select(p => p.HourlyRate).FirstOrDefaultAsync(ct);
            if (currentRate != newPositionRate)
                throw new Shift.Application.Common.Exceptions.ForbiddenAccessException(
                    "Bu değişiklik kişinin saat ücretini değiştirir. Yalnızca işletme sahibi yapabilir.");
        }

        var changed = user.PositionId != request.PositionId;
        user.PositionId = request.PositionId;
        user.UpdatedAt = DateTime.UtcNow;
        if (changed)
            Notifier.Add(_db, user.Id, NotificationType.PositionChanged, "Pozisyonun güncellendi.", null);
        await _db.SaveChangesAsync(ct);
    }
}
