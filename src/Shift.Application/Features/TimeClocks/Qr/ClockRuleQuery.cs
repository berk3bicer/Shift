using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Entities = Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Qr;

// Personelin giriş-çıkış ekranı hangi düğmeyi göstereceğini buradan öğrenir
// (mesai ayarlarının tamamını yalnız yöneticiler okur).
public record ClockRuleQuery : IRequest<ClockRule>;

public record ClockRule(bool RequireQr);

public class ClockRuleHandler(IShiftDbContext db) : IRequestHandler<ClockRuleQuery, ClockRule>
{
    public async Task<ClockRule> Handle(ClockRuleQuery request, CancellationToken ct)
        => new((await db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Entities.OvertimeSettings()).RequireQrClock);
}
