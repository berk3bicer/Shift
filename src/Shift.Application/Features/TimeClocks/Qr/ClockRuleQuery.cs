using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.TimeClocks.Breaks;
using Entities = Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Qr;

// Personelin giriş-çıkış ekranı hangi düğmeyi göstereceğini buradan öğrenir
// (mesai ayarlarının tamamını yalnız yöneticiler okur). NeedsApproval: düğmeyle / kodsuz işlemi onaya düşer mi.
// BreakNeedsApproval: mola isteği için aynı soru (karar verecek kimsesi olmayan müdürün molası beklemez).
// ServerNow işletme duvar saatidir: geri sayım telefonun saatine güvenmesin.
public record ClockRuleQuery : IRequest<ClockRule>;

public record ClockRule(bool RequireQr, bool TrackBreaks, bool NeedsApproval, bool BreakNeedsApproval,
    IReadOnlyList<BreakTypeDto> BreakTypes, DateTime ServerNow);

public class ClockRuleHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<ClockRuleQuery, ClockRule>
{
    public async Task<ClockRule> Handle(ClockRuleQuery request, CancellationToken ct)
    {
        var settings = await db.OvertimeSettings.FirstOrDefaultAsync(ct) ?? new Entities.OvertimeSettings();
        var me = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        // Mola açık girişin şubesinde sorulur; giriş yoksa kişinin şubelerinde.
        var branches = await db.TimeClocks.Where(t => t.UserId == me && t.CheckOutTime == null).Select(t => t.BranchId).ToListAsync(ct);
        if (branches.Count == 0)
            branches = await db.UserBranches.Where(b => b.UserId == me).Select(b => b.BranchId).ToListAsync(ct);
        var types = await db.BreakTypes.Where(t => t.IsActive).OrderBy(t => t.SortOrder)
            .Select(t => new BreakTypeDto(t.Id, t.Name, t.Minutes, t.Deduction)).ToListAsync(ct);
        var now = BusinessTime.Now();
        return new(settings.RequireQrClock, settings.TrackBreaks, await ClockRequests.NeedsApprovalAsync(db, me, ct),
            await ClockRequests.BreakWaitsAsync(db, me, branches, ct), types, now.AddTicks(-(now.Ticks % TimeSpan.TicksPerSecond)));
    }
}

// Giriş-çıkış yöntemi ("Yalnız QR" / "Düğmeler") ve mola kaydı. Mesai ayarlarından ayrıdır:
// sahibin yanında bu izni verdiği rol de değiştirir.
public record UpdateClockModeCommand(bool RequireQrClock, bool TrackBreaks) : IRequest;

public class UpdateClockModeHandler(IShiftDbContext db) : IRequestHandler<UpdateClockModeCommand>
{
    public async Task Handle(UpdateClockModeCommand request, CancellationToken ct)
    {
        var settings = await db.OvertimeSettings.FirstOrDefaultAsync(ct);
        if (settings is null) db.OvertimeSettings.Add(settings = new Entities.OvertimeSettings());
        else settings.UpdatedAt = DateTime.UtcNow;
        settings.RequireQrClock = request.RequireQrClock;
        settings.TrackBreaks = request.TrackBreaks;
        await db.SaveChangesAsync(ct);
    }
}
