using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Staff.SetRate;

// Kişiye özel saat ücreti. null = pozisyon ücretine dön. Sonraki hesaplara yansır;
// kapanmış bordro donuk kalır.
public record SetStaffRateCommand(Guid UserId, decimal? HourlyRate) : IRequest;

public class SetStaffRateValidator : AbstractValidator<SetStaffRateCommand>
{
    public SetStaffRateValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.HourlyRate).GreaterThanOrEqualTo(0).When(x => x.HourlyRate.HasValue);
    }
}

public class SetStaffRateHandler : IRequestHandler<SetStaffRateCommand>
{
    private readonly IShiftDbContext _db;

    public SetStaffRateHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(SetStaffRateCommand request, CancellationToken ct)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        user.HourlyRateOverride = request.HourlyRate;
        user.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }
}
