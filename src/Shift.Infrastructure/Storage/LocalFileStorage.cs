using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Attachments;

namespace Shift.Infrastructure.Storage;

// IFileStorage'ın YEREL MOCK implementasyonu (dev/demo; R2 credential gelince swap).
// Presigned kalıbını yerelde taklit eder: yükleme/indirme URL'leri backend'in KENDİ
// /api/files/local ucuna işaret eder, HMAC imza + süre taşır. Byte'lar yerel klasöre yazılır.
// Gerçek R2'de bu URL'ler doğrudan R2'ye gider; akış (URL al → PUT → key kaydet) aynı kalır.
public class LocalFileStorage : IFileStorage
{
    public const string Read = "GET";
    public const string Write = "PUT";

    private readonly FileStorageOptions _opt;

    public LocalFileStorage(IOptions<FileStorageOptions> options)
    {
        _opt = options.Value;
    }

    public Task<FileUploadTarget> CreateUploadUrlAsync(string key, string contentType, CancellationToken ct)
        => Task.FromResult(new FileUploadTarget(BuildSignedUrl(key, Write), Write));

    public Task<string> CreateDownloadUrlAsync(string key, CancellationToken ct)
        => Task.FromResult(BuildSignedUrl(key, Read));

    public Task DeleteAsync(string key, CancellationToken ct)
    {
        var path = ResolvePath(key);
        if (File.Exists(path)) File.Delete(path);
        return Task.CompletedTask;
    }

    // ── Mock ucunun (FilesController) kullandığı yardımcılar ──

    // İmza yöntemi de kapsar: fotoğrafı görme bağlantısı üstüne yazmaya yaramaz.
    public bool ValidateSignature(string method, string key, long exp, string sig)
    {
        if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > exp)
            return false;   // süresi geçmiş
        var expected = ComputeSignature(method, key, exp);
        // Sabit-zamanlı karşılaştırma (timing attack'a kapalı).
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(sig));
    }

    // Yazılmış dosyanın üstüne yazılmaz (false döner): yükleme bağlantısı da tek kullanımlıktır.
    // Önce geçici dosyaya yazılır, yarım kalan yükleme anahtarı kilitlemesin.
    public async Task<bool> SaveAsync(string key, Stream content, CancellationToken ct)
    {
        var path = ResolvePath(key);
        if (File.Exists(path)) return false;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        if (new DriveInfo(Path.GetFullPath(_opt.LocalBasePath)).AvailableFreeSpace < _opt.MinFreeGb * 1024L * 1024 * 1024)
            throw new IOException($"Diskte {_opt.MinFreeGb} GB'tan az yer kaldı, fotoğraf alınmadı.");
        var temp = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            await using (var fs = File.Create(temp))
            {
                await content.CopyToAsync(fs, ct);
                var head = new byte[12];
                fs.Position = 0;
                var read = await fs.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, ct);
                if (!PhotoRules.LooksLikePhoto(head.AsSpan(0, read)))
                    throw new InvalidOperationException("Bu dosya bir fotoğraf değil.");
            }
            File.Move(temp, path, overwrite: false);
            return true;
        }
        catch (IOException) when (File.Exists(path))
        {
            return false;
        }
        finally
        {
            File.Delete(temp);
        }
    }

    public bool TryOpenRead(string key, out Stream stream, out string contentType)
    {
        var path = ResolvePath(key);
        contentType = GuessContentType(key);
        if (!File.Exists(path)) { stream = Stream.Null; return false; }
        stream = File.OpenRead(path);
        return true;
    }

    // Bu andan önce yazılmış dosyaların anahtarları (yarım kalmış .tmp dosyaları dahil).
    public IEnumerable<string> KeysOlderThan(DateTime utc)
    {
        var root = Path.GetFullPath(_opt.LocalBasePath);
        if (!Directory.Exists(root)) return [];
        return Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories)
            .Where(f => File.GetLastWriteTimeUtc(f) < utc)
            .Select(f => Path.GetRelativePath(root, f).Replace(Path.DirectorySeparatorChar, '/'));
    }

    // ── İç yardımcılar ──

    private string BuildSignedUrl(string key, string method)
    {
        var exp = DateTimeOffset.UtcNow.AddMinutes(_opt.UrlExpiryMinutes).ToUnixTimeSeconds();
        var sig = ComputeSignature(method, key, exp);
        var baseUrl = _opt.PublicBaseUrl.TrimEnd('/');
        return $"{baseUrl}/api/files/local?key={Uri.EscapeDataString(key)}&exp={exp}&sig={Uri.EscapeDataString(sig)}";
    }

    private string ComputeSignature(string method, string key, long exp)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_opt.SigningSecret));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes($"{method}|{key}|{exp}"));
        return Convert.ToBase64String(hash);
    }

    // key'i base klasöre güvenli çöz (path traversal'a kapalı). ".." klasörün içinde kalsa da
    // reddedilir: bir kaydın anahtarı başka kaydın dosyasına çıkmasın.
    private string ResolvePath(string key)
    {
        if (key.Split('/', '\\').Contains(".."))
            throw new InvalidOperationException("Geçersiz dosya yolu.");
        var baseFull = Path.GetFullPath(_opt.LocalBasePath);
        var full = Path.GetFullPath(Path.Combine(baseFull, key));
        if (!full.StartsWith(baseFull + Path.DirectorySeparatorChar, StringComparison.Ordinal)
            && full != baseFull)
            throw new InvalidOperationException("Geçersiz dosya yolu.");
        return full;
    }

    private static string GuessContentType(string key) =>
        Path.GetExtension(key).ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".gif" => "image/gif",
            ".heic" => "image/heic",
            ".heif" => "image/heif",
            _ => "application/octet-stream"
        };
}
