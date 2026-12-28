using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Positions.Create;

public class CreatePositionHandler : IRequestHandler<CreatePositionCommand, CreatePositionResult>
{
    private readonly IShiftDbContext _db;

    public CreatePositionHandler(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<CreatePositionResult> Handle(CreatePositionCommand request, CancellationToken ct)
    {
        // Aynı isimde pozisyon var mı? (global filter → sadece bu tenant) Kullanımdan kalkmış olan geri açılır.
        var existing = await _db.Positions.FirstOrDefaultAsync(p => p.Name == request.Name, ct);
        if (existing is { IsActive: true })
            throw new InvalidOperationException("Bu isimde bir pozisyon zaten var.");

        if (!request.CanSetRate && request.HourlyRate is not null)
            throw new Shift.Application.Common.Exceptions.ForbiddenAccessException("Saat ücretini yalnızca işletme sahibi belirleyebilir.");

        if (existing is not null)
        {
            existing.IsActive = true;
            existing.ColorCode = request.ColorCode;
            if (request.CanSetRate) existing.HourlyRate = request.HourlyRate;
            existing.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
            return new CreatePositionResult(existing.Id);
        }

        var position = new Position
        {
            // TenantId YOK — interceptor damgalar
            Name = request.Name,
            ColorCode = request.ColorCode,
            HourlyRate = request.HourlyRate
        };

        _db.Positions.Add(position);
        await _db.SaveChangesAsync(ct);

        return new CreatePositionResult(position.Id);
    }
}