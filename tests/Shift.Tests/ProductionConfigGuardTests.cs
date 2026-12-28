using Microsoft.Extensions.Configuration;
using Shift.API;
using Shift.API.Middleware;

namespace Shift.Tests;

public class ProductionConfigGuardTests
{
    private static Dictionary<string, string?> Valid() => new()
    {
        ["Jwt:Key"] = new string('a', 48),
        ["FileStorage:SigningSecret"] = new string('b', 48),
        ["Bff:SharedSecret"] = new string('c', 48),
        ["ConnectionStrings:DefaultConnection"] = "Host=db;Database=shift",
        ["Documents:Key"] = Convert.ToBase64String(new byte[32]),
        ["App:BaseUrl"] = "https://panel.example.com",
        ["FileStorage:PublicBaseUrl"] = "https://api.example.com",
    };

    private static IReadOnlyList<string> Problems(Dictionary<string, string?> values)
        => ProductionConfigGuard.Problems(new ConfigurationBuilder().AddInMemoryCollection(values).Build());

    [Fact]
    public void Tam_Ayar_Gecer() => Assert.Empty(Problems(Valid()));

    [Theory]
    [InlineData("Jwt:Key", "")]
    [InlineData("Jwt:Key", "kisa")]
    [InlineData("Jwt:Key", "bu-cok-gizli-bir-anahtar-en-az-32-karakter-olmali-2026")]
    [InlineData("FileStorage:SigningSecret", "dev-local-storage-signing-secret-change-me")]
    [InlineData("Bff:SharedSecret", null)]
    [InlineData("ConnectionStrings:DefaultConnection", "")]
    [InlineData("App:BaseUrl", "http://localhost:3000")]
    [InlineData("FileStorage:PublicBaseUrl", "")]
    [InlineData("Documents:Key", "")]
    [InlineData("Documents:Key", "kisa")]
    [InlineData("Documents:Key", "Z2VsaXN0aXJtZS1iZWxnZS1hbmFodGFyaS0zMmJ5dGU=")]
    public void Eksik_Ya_Da_Bilinen_Deger_Reddedilir(string key, string? value)
    {
        var values = Valid();
        values[key] = value;
        Assert.StartsWith(key, Assert.Single(Problems(values)));
    }

    // Yönetim ekranı isteğe bağlı; yarım ya da bilinen değerle açılmaz.
    [Fact]
    public void Yonetim_Girisi_Ya_Tam_Verilir_Ya_Hic()
    {
        var hash = BCrypt.Net.BCrypt.HashPassword("uzun-bir-sifre", 4);
        List<string> With(string? email, string? value)
        {
            var values = Valid();
            values["Admin:Email"] = email;
            values["Admin:PasswordHash"] = value;
            return Problems(values).ToList();
        }
        Assert.Empty(With("a@b.com", hash));
        Assert.StartsWith("Admin:Email", Assert.Single(With("", hash)));
        Assert.StartsWith("Admin:PasswordHash", Assert.Single(With("a@b.com", "acik-sifre")));
        Assert.StartsWith("Admin:PasswordHash", Assert.Single(With("a@b.com", AdminAuth.DevelopmentHash)));
    }

    // İç hata metni (SQL, dosya yolu) dışarı sızmaz; iş kuralı mesajı aynen gider.
    [Fact]
    public void Sunucu_Hatasinin_Ic_Metni_Gosterilmez()
    {
        Assert.DoesNotContain("tablo", GlobalExceptionHandler.Describe(new Exception("gizli tablo adı")).Detail);
        Assert.Equal("kural", GlobalExceptionHandler.Describe(new InvalidOperationException("kural")).Detail);
        Assert.Equal("Ad zorunlu. Sayı büyük.", GlobalExceptionHandler.Describe(new FluentValidation.ValidationException(
            [new("Ad", "Ad zorunlu."), new("X", "Sayı büyük."), new("Y", "Sayı büyük.")])).Detail);
    }
}
