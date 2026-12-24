namespace Shift.Application.Common.Services;

// Yeni şifre kuralı: kayıt, davet ve sıfırlamada aynı. Eski kısa şifreyle giriş sürer.
// Paneldeki aynı sınır: web/lib/password.ts.
public static class PasswordRules
{
    public const int MinLength = 8;
    // Şifre özeti (bcrypt) ilk 72 baytı kullanır; gerisi sessizce yok sayılırdı.
    public const int MaxLength = 72;
    public static readonly string TooLong = $"Şifre en çok {MaxLength} karakter olabilir.";
}
