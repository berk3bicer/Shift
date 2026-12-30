using System.Threading.RateLimiting;

namespace Shift.API.RateLimiting;

// Anonim auth uçlarının IP bazlı limitleri. Neden IP bazlı, e-posta bazlı değil:
// e-posta bazlı limit "bu e-posta kayıtlı mı?" sorusuna cevap sızdırabilir (enumeration).
// Girişteki hesap sınırı kayıtlı olmayan e-postayı da aynı sayar: FailedLoginLimit.cs.
// Limit aşılana KADAR cevaplar aynı kalır; aşınca herkes için 429.
// Konfig testte assert edilir (RateLimitPolicyTests) — middleware sayaç testi kırılgan olurdu.
public static class AuthRateLimitPolicies
{
    // register / forgot-password / reset-password / resend-invite:
    // e-posta tetikler, token tüketir ya da hesap yaratır → dar pencere (bombardıman önleme).
    public const string AuthStrict = "auth-strict";

    // invite-info ve accept-invite: ekip aynı Wi-Fi'dan (tek IP) art arda katılır, dar pencere onları durdururdu.
    // Kişi başına en az iki istek (ekranı açma + kabul).
    // Davet anahtarı uzun ve rastgeledir, deneyerek bulunamaz.
    public const string AuthInvite = "auth-invite";

    // Kurucunun yönetim girişi: tek kişi girer, her deneme sayılır. Hatalı deneme sınırı buna ek: FailedLoginLimit.cs.
    public const string AuthLogin = "auth-login";

    public static FixedWindowRateLimiterOptions StrictWindow() => new()
    {
        PermitLimit = 5,
        Window = TimeSpan.FromMinutes(15),
        QueueLimit = 0, // bekletme yok — aşan istek anında 429
    };

    public static FixedWindowRateLimiterOptions InviteWindow() => new()
    {
        PermitLimit = 120,
        Window = TimeSpan.FromMinutes(15),
        QueueLimit = 0,
    };

    public static FixedWindowRateLimiterOptions LoginWindow() => new()
    {
        PermitLimit = 10,
        Window = TimeSpan.FromMinutes(5),
        QueueLimit = 0,
    };
}
