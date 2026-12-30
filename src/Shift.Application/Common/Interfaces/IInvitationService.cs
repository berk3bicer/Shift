using Shift.Domain.Entities;

namespace Shift.Application.Common.Interfaces;

// Davet e-postası gönderimi — CreateStaff (ilk davet) ve resend-invite (tekrar gönder)
// aynı adımları paylaşır: eski aktif token'ları iptal et + yeni token üret + e-posta.
public interface IInvitationService
{
    Task SendInviteAsync(User user, CancellationToken ct);

    // Yüz yüze davet kodu: e-posta gitmez, yalnız önceki kodlar iptal olur. Ham token yalnız dönen adreste.
    Task<(string Url, DateTime ExpiresAt)> CreateCodeAsync(User user, CancellationToken ct);

    // Bekleyen kayıtları tek seferde yazar, sonra e-postaları gönderir. Gönderilemeyen kişilerin
    // Id'lerini döner: biri patlarsa diğerlerinin daveti durmaz.
    Task<IReadOnlySet<Guid>> SendInvitesAsync(IReadOnlyList<User> users, CancellationToken ct);
}
