using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Account;

// Sahibin "Günlük işleri ben de yürütüyorum" seçimi ve giriş-çıkış onayını şubelerde kimin aldığı.
// Yalnız bildirimi değiştirir; sahip her şeyi görmeye ve karar vermeye devam eder.
public record GetDailyWorkQuery : IRequest<DailyWorkDto>;

public record UpdateDailyWorkCommand(bool RunsDailyWork) : IRequest;

// Managers boşsa o şubenin onayları sahibe gelir.
public record DailyWorkDto(bool RunsDailyWork, IReadOnlyList<DailyWorkBranchDto> Branches);

public record DailyWorkBranchDto(Guid BranchId, string Name, IReadOnlyList<string> Managers);

public class DailyWorkHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    : IRequestHandler<GetDailyWorkQuery, DailyWorkDto>, IRequestHandler<UpdateDailyWorkCommand>
{
    private async Task<User> MeAsync(CancellationToken ct)
    {
        var id = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        return await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
    }

    public async Task<DailyWorkDto> Handle(GetDailyWorkQuery request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var branches = await db.Branches.Where(b => b.IsActive).OrderBy(b => b.Name)
            .Select(b => new { b.Id, b.Name }).ToListAsync(ct);
        var rows = new List<DailyWorkBranchDto>();
        foreach (var b in branches)
        {
            var ids = await Notifier.Managers(db, [b.Id], Permission.ClockFix).ToListAsync(ct);
            var names = await db.Users.Where(u => ids.Contains(u.Id)).OrderBy(u => u.FullName).Select(u => u.FullName).ToListAsync(ct);
            rows.Add(new(b.Id, b.Name, names));
        }
        return new(me.RunsDailyWork, rows);
    }

    public async Task Handle(UpdateDailyWorkCommand request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        me.RunsDailyWork = request.RunsDailyWork;
        me.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }
}
