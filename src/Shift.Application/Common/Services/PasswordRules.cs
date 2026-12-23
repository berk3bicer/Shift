namespace Shift.Application.Common.Services;

// Yeni şifre kuralı: kayıt, davet ve sıfırlamada aynı. Eski kısa şifreyle giriş sürer.
// Paneldeki aynı sınır: web/lib/password.ts.
public static class PasswordRules
{
    public const int MinLength = 8;
}
