namespace Shift.API;

// Canlıda geliştirme ayarlarıyla açılmayı engeller. Depodaki anahtarlar herkesçe bilinir: canlıda
// kullanılırsa başkası oturum ya da dosya bağlantısı imzalayabilir. Eksik ayarda API hiç açılmaz.
public static class ProductionConfigGuard
{
    private const int MinSecretLength = 32;

    // Bir zamanlar depoya yazılmış değerler. Git geçmişinde kaldıkları için bir daha kullanılamaz.
    private static readonly string[] LeakedSecrets =
    [
        "bu-cok-gizli-bir-anahtar-en-az-32-karakter-olmali-2026",
        "dev-local-storage-signing-secret-change-me",
    ];

    // appsettings.Development.json'daki belge anahtarı.
    private const string DevelopmentDocumentKey = "Z2VsaXN0aXJtZS1iZWxnZS1hbmFodGFyaS0zMmJ5dGU=";

    public static IReadOnlyList<string> Problems(IConfiguration config)
    {
        var problems = new List<string>();

        foreach (var key in new[] { "Jwt:Key", "FileStorage:SigningSecret", "Bff:SharedSecret" })
        {
            var value = config[key];
            if (string.IsNullOrWhiteSpace(value) || value.Length < MinSecretLength)
                problems.Add($"{key}: en az {MinSecretLength} karakterlik rastgele bir değer verin.");
            else if (LeakedSecrets.Contains(value))
                problems.Add($"{key}: geliştirme anahtarı canlıda kullanılamaz, yenisini üretin.");
        }

        var documentKey = config["Documents:Key"];
        Span<byte> bytes = stackalloc byte[48];
        if (string.IsNullOrWhiteSpace(documentKey) || !Convert.TryFromBase64String(documentKey, bytes, out var length) || length != 32)
            problems.Add("Documents:Key: 32 baytlık rastgele anahtarı base64 olarak verin (openssl rand -base64 32).");
        else if (documentKey == DevelopmentDocumentKey)
            problems.Add("Documents:Key: geliştirme anahtarı canlıda kullanılamaz, yenisini üretin.");

        if (string.IsNullOrWhiteSpace(config.GetConnectionString("DefaultConnection")))
            problems.Add("ConnectionStrings:DefaultConnection: veritabanı bağlantısını verin.");

        // Davet ve şifre e-postalarındaki linkler ile fotoğraf adresleri buradan kurulur.
        foreach (var key in new[] { "App:BaseUrl", "FileStorage:PublicBaseUrl" })
            if (!Uri.TryCreate(config[key], UriKind.Absolute, out var url) || url.IsLoopback)
                problems.Add($"{key}: herkese açık adresi verin (https://…).");

        // Yönetim ekranı isteğe bağlı: hiç verilmezse kapalı kalır, yarım verilirse API açılmaz.
        var (adminEmail, adminHash) = (config["Admin:Email"], config["Admin:PasswordHash"]);
        if (!string.IsNullOrWhiteSpace(adminEmail) || !string.IsNullOrWhiteSpace(adminHash))
        {
            if (string.IsNullOrWhiteSpace(adminEmail))
                problems.Add("Admin:Email: yönetim ekranının giriş e-postasını verin.");
            if (adminHash is null || !AdminAuth.LooksLikeHash(adminHash))
                problems.Add("Admin:PasswordHash: `dotnet run --project src/Shift.API -- yonetim-sifresi` çıktısını verin.");
            else if (adminHash == AdminAuth.DevelopmentHash)
                problems.Add("Admin:PasswordHash: geliştirme şifresi canlıda kullanılamaz, yenisini üretin.");
        }

        var totp = config["Admin:TotpSecret"];
        if (!string.IsNullOrWhiteSpace(totp) && Totp.Decode(totp) is null)
            problems.Add("Admin:TotpSecret: `dotnet run --project src/Shift.API -- yonetim-kodu` çıktısını verin.");

        return problems;
    }

    public static void EnsureReady(IConfiguration config)
    {
        var problems = Problems(config);
        if (problems.Count > 0)
            throw new InvalidOperationException(
                "Canlı ayarları eksik, API açılmadı. Ortam değişkeninde ':' yerine '__' yazın (Jwt__Key gibi).\n- "
                + string.Join("\n- ", problems));
    }
}
