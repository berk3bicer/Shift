namespace Shift.Application.Common.Services;

// Yeni şifre kuralı: kayıt, davet ve sıfırlamada aynı. Eski kısa şifreyle giriş sürer.
// Paneldeki aynı sınır: web/lib/password.ts.
public static class PasswordRules
{
    public const int MinLength = 8;
    // Şifre özeti (bcrypt) ilk 72 baytı kullanır; gerisi sessizce yok sayılırdı.
    public const int MaxLength = 72;
    public static readonly string TooLong = $"Şifre en çok {MaxLength} karakter olabilir.";
    public const string TooCommon = "Bu şifre çok bilinen bir şifre, kolay tahmin edilir. Başka bir şifre seç.";

    // Saldırganın ilk denedikleri (en az 8 karakterli olanlar). Bütün listeyi tutmaz; en bilinenleri keser.
    private static readonly HashSet<string> Common = new(StringComparer.OrdinalIgnoreCase)
    {
        "12345678", "123456789", "1234567890", "87654321", "123123123", "12341234", "11223344", "123456aa", "1234abcd",
        "1q2w3e4r", "1q2w3e4r5t", "1qaz2wsx", "qwertyui", "qwertyuiop", "qwerty123", "asdfghjk", "asdfasdf", "abcd1234", "abc12345",
        "password", "password1", "password123", "passw0rd", "iloveyou", "sunshine", "princess", "football", "welcome1", "trustno1",
        "sifre123", "sifre12345", "şifre123", "parola123", "deneme123", "qazwsxedc",
        "galatasaray", "galatasaray1905", "fenerbahce", "fenerbahçe", "fenerbahce1907", "besiktas", "beşiktaş", "besiktas1903",
        "trabzonspor", "istanbul34", "shiftle123", "shiftle2026", "shiftle2027",
    };

    public static bool IsCommon(string? password)
        => password is { Length: > 0 } && (Common.Contains(password) || password.Distinct().Count() == 1);
}
