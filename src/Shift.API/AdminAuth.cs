using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace Shift.API;

// Kurucunun yönetim ekranı girişi. İşletme hesaplarından tamamen ayrı: tek kişi, ayarlardan okunur
// (Admin:Email, Admin:PasswordHash). Ayar yoksa giriş kapalıdır.
// Admin:TotpSecret verilirse şifreden sonra doğrulama uygulamasındaki kod da istenir.
public static class AdminAuth
{
    public const string Scheme = "Admin";
    public const string DevelopmentHash = "$2a$12$8kq.RxYYrpjSpbfcbX26Be18T6amyfblLjFWluBUW4KRfCLIECQoa";
    private const string Audience = "ShiftleAdmin";
    private const int MinPasswordLength = 12;
    private static readonly TimeSpan Lifetime = TimeSpan.FromHours(8);

    // Yanlış e-postada da şifre doğrulaması kadar süre geçsin: yanıt süresi e-postayı ele vermesin.
    private static readonly string DummyHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString());

    // Doğruysa oturum token'ı, değilse null.
    public static string? Login(IConfiguration config, string? email, string? password, string? code = null)
    {
        var (adminEmail, hash) = (config["Admin:Email"], config["Admin:PasswordHash"]);
        var configured = !string.IsNullOrWhiteSpace(adminEmail) && hash is not null && LooksLikeHash(hash);
        var emailOk = configured && string.Equals(email?.Trim(), adminEmail!.Trim(), StringComparison.OrdinalIgnoreCase);
        var passwordOk = BCrypt.Net.BCrypt.Verify(password ?? "", emailOk ? hash : DummyHash);
        if (!emailOk || !passwordOk) return null;
        // Kod yalnız şifre doğruysa denenir; hata metni ikisinde de aynıdır.
        var secret = config["Admin:TotpSecret"];
        if (!string.IsNullOrWhiteSpace(secret) && !Totp.Verify(secret, code, DateTimeOffset.UtcNow)) return null;

        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
            issuer: config["Jwt:Issuer"], audience: Audience,
            claims: [new Claim(ClaimTypes.Email, adminEmail!)],
            expires: DateTime.UtcNow.Add(Lifetime),
            signingCredentials: new SigningCredentials(Key(config), SecurityAlgorithms.HmacSha256)));
    }

    public static TokenValidationParameters Validation(IConfiguration config) => new()
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = config["Jwt:Issuer"],
        ValidAudience = Audience,
        IssuerSigningKey = Key(config)
    };

    // İmza anahtarı şifreye ve ikinci adıma da bağlı: biri değişince açık yönetim oturumları düşer.
    private static SymmetricSecurityKey Key(IConfiguration config)
        => new(HMACSHA256.HashData(Encoding.UTF8.GetBytes(config["Jwt:Key"]!),
            Encoding.UTF8.GetBytes($"admin:{config["Admin:PasswordHash"]}{config["Admin:TotpSecret"]}")));

    public static bool LooksLikeHash(string value) => value.StartsWith("$2") && value.Length == 60;

    public static int PrintHash()
    {
        Console.Error.Write($"Yönetim şifresi (en az {MinPasswordLength} karakter): ");
        var password = Console.IsInputRedirected ? Console.ReadLine() ?? "" : ReadHidden();
        if (password.Length < MinPasswordLength)
        {
            Console.Error.WriteLine($"Şifre en az {MinPasswordLength} karakter olmalı.");
            return 1;
        }
        Console.WriteLine(BCrypt.Net.BCrypt.HashPassword(password, 12));
        return 0;
    }

    public static int PrintTotpSecret()
    {
        var secret = Totp.NewSecret();
        Console.Error.WriteLine("1) Doğrulama uygulamasında elle kurulum anahtarı olarak gir ya da bu adresi aç:");
        Console.Error.WriteLine($"   otpauth://totp/Shiftle%20y%C3%B6netim?secret={secret}&issuer=Shiftle");
        Console.Error.WriteLine("2) Aşağıdaki satırı API ortam dosyasına ekle ve API'yi yeniden başlat.");
        Console.WriteLine($"Admin__TotpSecret={secret}");
        return 0;
    }

    private static string ReadHidden()
    {
        var text = new StringBuilder();
        while (Console.ReadKey(intercept: true) is { Key: not ConsoleKey.Enter } key)
        {
            if (key.Key == ConsoleKey.Backspace) { if (text.Length > 0) text.Length--; }
            else if (!char.IsControl(key.KeyChar)) text.Append(key.KeyChar);
        }
        Console.Error.WriteLine();
        return text.ToString();
    }
}
