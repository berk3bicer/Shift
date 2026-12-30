using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// İzinli kişiyi o günün işi rahatsız etmesin. Ayrım:
//   • Gitmez: gruba giden günlük iş (pozisyona verilen görev, havuzdaki vardiya, "vardiyan yaklaşıyor",
//     yöneticilere giden günlük haberler ve onay istekleri; onları işteki yönetici, yoksa sahip alır).
//   • Gider: kişinin kendisiyle ilgili olan (vardiyası yayınlandı/değişti, izin ve takas kararı, saat ve ücret
//     bilgisi, adıyla verilen görev) ve bütün ekibe duyuru.
public static class LeaveQuiet
{
    // userIds içinden bugün izinli olmayanlar. Onaylı izni varken giriş yapmış kişi işte sayılır.
    // jobDay: işin günü (görevin tarihi, vardiyanın günü); o gün izinli olan da çıkar.
    public static async Task<List<Guid>> AtWorkAsync(IShiftDbContext db, IReadOnlyCollection<Guid> userIds,
        CancellationToken ct, DateOnly? jobDay = null)
    {
        if (userIds.Count == 0) return [];
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        var off = await OffAsync(db, userIds, today, ct);
        if (off.Count > 0)
            off.ExceptWith(await db.TimeClocks.IgnoreQueryFilters()
                .Where(t => off.Contains(t.UserId) && t.CheckOutTime == null && t.RejectedAt == null)
                .Select(t => t.UserId).ToListAsync(ct));
        if (jobDay is { } day && day != today) off.UnionWith(await OffAsync(db, userIds, day, ct));
        return userIds.Where(id => !off.Contains(id)).ToList();
    }

    // Oturumsuz süpürme de sorar: kişiler zaten tek işletmeden seçilmiştir, süzgece gerek yok.
    public static async Task<HashSet<Guid>> OffAsync(IShiftDbContext db, IReadOnlyCollection<Guid> userIds, DateOnly day, CancellationToken ct)
        => (await db.TimeOffRequests.IgnoreQueryFilters()
            .Where(r => userIds.Contains(r.UserId) && r.Status == TimeOffStatus.Approved && r.StartDate <= day && r.EndDate >= day)
            .Select(r => r.UserId).ToListAsync(ct)).ToHashSet();
}
