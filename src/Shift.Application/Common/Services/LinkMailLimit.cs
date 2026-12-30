using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Bağlantı e-postalarının (davet, sıfırlama, doğrulama) sınırı. Ağ (IP) sınırı adres değiştirerek
// aşılır; bunlar aşılmaz: kimse bir kişinin gelen kutusunu dolduramaz, tek hesap yüzlerce yabancıya yazamaz.
public static class LinkMailLimit
{
    public const int PerPersonPerHour = 3;
    public const int InvitesPerBusinessPerDay = 200;

    // Sınır dolduysa kişi kilitli kalmaz: son bağlantısı en çok bir saat önce gitmiştir ve hâlâ geçerlidir.
    public static async Task<bool> ReachedAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
    {
        var since = DateTime.UtcNow.AddHours(-1);
        // Yüz yüze davet kodu e-posta değildir, sayılmaz.
        return await db.OneTimeTokens.IgnoreQueryFilters()
            .CountAsync(t => t.UserId == userId && t.Purpose != TokenPurpose.InviteCode && t.CreatedAt > since, ct) >= PerPersonPerHour;
    }

    public static async Task EnsureAsync(IShiftDbContext db, Guid userId, CancellationToken ct)
    {
        if (await ReachedAsync(db, userId, ct))
            throw new InvalidOperationException(
                $"Bu adrese son bir saatte {PerPersonPerHour} e-posta gönderildi. Son gelen bağlantı geçerli, spam klasörüne de bak.");
    }

    public static async Task EnsureInvitesAsync(IShiftDbContext db, User invited, int count, CancellationToken ct)
    {
        var since = DateTime.UtcNow.AddDays(-1);
        // Yeni eklenen kişinin işletmesi kaydedilirken yazılır; o an oturumun işletme süzgeci geçerlidir.
        // "Şifremi unuttum" ise oturumsuzdur, süzgeç hiçbir satırı göstermez.
        var tokens = invited.TenantId == Guid.Empty ? db.OneTimeTokens
            : db.OneTimeTokens.IgnoreQueryFilters().Where(t => t.TenantId == invited.TenantId);
        var sent = await tokens.CountAsync(t => t.Purpose == TokenPurpose.Invite && t.CreatedAt > since, ct);
        if (sent + count > InvitesPerBusinessPerDay)
            throw new InvalidOperationException($"Bir günde en çok {InvitesPerBusinessPerDay} davet gönderilebilir. Kalanları yarın gönder.");
    }
}
