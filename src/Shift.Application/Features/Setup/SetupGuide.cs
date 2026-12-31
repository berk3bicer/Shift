using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Setup.Sectors;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Setup;

// Ana sayfadaki "Başlangıç" kartı: yeni işletmenin ilk adımları. Adımlar saklanmaz, gerçek
// kayıtlardan okunur; hepsi yapılınca ya da sahip kapatınca kart bir daha görünmez.
public record SetupGuideQuery : IRequest<SetupGuideDto>;

// DraftWeek: yayınlanmayı bekleyen ilk haftanın Pazartesi'si ("Yayınla" adımı oraya götürür).
// Opens/Closes: alanın saatleri, "İlk haftanı kur" penceresi bunlarla açılır.
public record SetupGuideDto(bool Show, bool Team, bool Checklists, bool Week, bool Published, bool ClockIn, DateOnly? DraftWeek,
    string Opens, string Closes);

public record CloseSetupGuideCommand : IRequest;

public class SetupGuideHandlers : IRequestHandler<SetupGuideQuery, SetupGuideDto>, IRequestHandler<CloseSetupGuideCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ITenantProvider _tenant;
    private readonly ICurrentUserProvider _currentUser;

    public SetupGuideHandlers(IShiftDbContext db, ITenantProvider tenant, ICurrentUserProvider currentUser)
    {
        _db = db;
        _tenant = tenant;
        _currentUser = currentUser;
    }

    public async Task<SetupGuideDto> Handle(SetupGuideQuery q, CancellationToken ct)
    {
        // Tenant tablosunda global filtre yok, Id açıkça verilir.
        var id = _tenant.GetTenantId();
        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id, ct);
        var pack = SectorCatalog.For(tenant?.Type ?? BusinessType.Other);
        var hidden = new SetupGuideDto(false, true, true, true, true, true, null, pack.Opens, pack.Closes);
        if (tenant is null || tenant.SetupGuideClosedAt is not null || !SubscriptionRules.Of(tenant, DateTime.UtcNow).CanWrite) return hidden;

        var me = _currentUser.GetUserId();
        var team = await _db.Users.AnyAsync(u => u.Id != me, ct);
        var lists = await _db.Checklists.AnyAsync(c => c.IsActive, ct);
        var week = await _db.Shifts.AnyAsync(ct);
        var published = await _db.Shifts.AnyAsync(s => s.Status == ShiftStatus.Published, ct);
        var clockIn = await _db.TimeClocks.AnyAsync(ct);
        if (team && lists && week && published && clockIn) return hidden;

        var monday = MondayOf(BusinessTime.Now());
        var draft = published ? null : await _db.Shifts.Where(s => s.Status == ShiftStatus.Draft && s.StartTime >= monday)
            .OrderBy(s => s.StartTime).Select(s => (DateTime?)s.StartTime).FirstOrDefaultAsync(ct);
        return new SetupGuideDto(true, team, lists, week, published, clockIn, draft is { } d ? DateOnly.FromDateTime(MondayOf(d)) : null,
            pack.Opens, pack.Closes);
    }

    public async Task Handle(CloseSetupGuideCommand r, CancellationToken ct)
    {
        var id = _tenant.GetTenantId();
        var tenant = await _db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new KeyNotFoundException("İşletme bulunamadı.");
        tenant.SetupGuideClosedAt ??= DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    private static DateTime MondayOf(DateTime d) => d.Date.AddDays(-(((int)d.DayOfWeek + 6) % 7));
}
