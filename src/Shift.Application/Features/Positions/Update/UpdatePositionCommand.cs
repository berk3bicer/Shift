using FluentValidation;
using Shift.Domain.Entities;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Positions.Update;

// Pozisyonu düzenle: ad, renk, saat ücreti, kullanımdan kaldır (IsActive=false).
// Silme yok: vardiya/bordro geçmişi bu pozisyona bağlı.
public record UpdatePositionCommand(
    Guid Id,
    string Name,
    string? ColorCode,
    decimal? HourlyRate,
    bool IsActive,
    // Saat ücretini yalnız sahip değiştirebilir; yönetici ücreti aynen gönderirse sorun yok.
    bool CanSetRate = true
) : IRequest;

public class UpdatePositionValidator : AbstractValidator<UpdatePositionCommand>
{
    public UpdatePositionValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.ColorCode)
            .Matches("^#[0-9A-Fa-f]{6}$")
            .When(x => !string.IsNullOrEmpty(x.ColorCode))
            .WithMessage("Renk kodu #RRGGBB formatında olmalı (örn. #22C55E).");
        RuleFor(x => x.HourlyRate).GreaterThanOrEqualTo(0).When(x => x.HourlyRate.HasValue);
    }
}

public class UpdatePositionHandler : IRequestHandler<UpdatePositionCommand>
{
    private readonly IShiftDbContext _db;

    public UpdatePositionHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(UpdatePositionCommand request, CancellationToken ct)
    {
        var position = await _db.Positions.FirstOrDefaultAsync(p => p.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Pozisyon bulunamadı.");

        var name = request.Name.Trim();
        if (await _db.Positions.AnyAsync(p => p.Id != request.Id && p.Name == name, ct))
            throw new InvalidOperationException("Bu isimde bir pozisyon zaten var.");

        // Kullanımdan kaldırırken aktif personeli olan pozisyon kapatılamaz (ücretsiz kalırlar).
        if (position.IsActive && !request.IsActive)
        {
            var inUse = await _db.Users.Where(UserStates.ActiveOrPending).CountAsync(u => u.PositionId == position.Id, ct);
            if (inUse > 0)
                throw new InvalidOperationException(
                    $"Bu pozisyonda {inUse} kişi var. Önce onları başka pozisyona taşıyın.");
        }

        // Ücreti görmeyen yönetici ücreti boş gönderir; mevcut ücret olduğu gibi kalır.
        if (!request.CanSetRate && request.HourlyRate is not null && request.HourlyRate != position.HourlyRate)
            throw new Shift.Application.Common.Exceptions.ForbiddenAccessException("Saat ücretini yalnızca işletme sahibi değiştirebilir.");

        position.Name = name;
        position.ColorCode = request.ColorCode;
        if (request.CanSetRate) position.HourlyRate = request.HourlyRate;
        position.IsActive = request.IsActive;
        position.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }
}
