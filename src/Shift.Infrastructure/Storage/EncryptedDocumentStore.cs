using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Shift.Application.Common.Interfaces;

namespace Shift.Infrastructure.Storage;

public class DocumentStorageOptions
{
    // Fotoğraf klasöründen AYRI olmalı: oranın yetim temizliği belgeleri tanımaz.
    public string BasePath { get; set; } = "App_Data/documents";
    public string Key { get; set; } = "";      // base64, 32 bayt
    public int MinFreeGb { get; set; } = 3;
}

// Belge dosyaları diskte AES-256-GCM ile şifreli durur: [sürüm 1][nonce 12][şifreli][etiket 16].
// İşletme ve anahtar adı doğrulamaya girer (AAD): dosya başka kaydın yerine konursa açılmaz.
public class EncryptedDocumentStore(IOptions<DocumentStorageOptions> options) : IDocumentStore
{
    private const byte Version = 1;
    private const int Nonce = 12, Tag = 16, Head = 1 + Nonce;
    private readonly DocumentStorageOptions _opt = options.Value;

    public async Task<string> SaveAsync(Guid tenantId, byte[] content, CancellationToken ct)
    {
        var key = $"{tenantId:N}/{Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(16))}";
        var data = new byte[Head + content.Length + Tag];
        data[0] = Version;
        RandomNumberGenerator.Fill(data.AsSpan(1, Nonce));
        using (var aes = new AesGcm(SecretKey(), Tag))
            aes.Encrypt(data.AsSpan(1, Nonce), content, data.AsSpan(Head, content.Length), data.AsSpan(Head + content.Length), Aad(tenantId, key));

        var path = DiskFiles.Resolve(_opt.BasePath, key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        DiskFiles.EnsureFreeSpace(_opt.BasePath, _opt.MinFreeGb, "dosya alınmadı");
        var temp = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            await File.WriteAllBytesAsync(temp, data, ct);
            File.Move(temp, path, overwrite: false);
        }
        finally
        {
            File.Delete(temp);
        }
        return key;
    }

    public async Task<byte[]> ReadAsync(Guid tenantId, string key, CancellationToken ct)
    {
        var path = DiskFiles.Resolve(_opt.BasePath, key);
        if (!File.Exists(path)) throw new InvalidDataException("Belge dosyası diskte yok.");
        var data = await File.ReadAllBytesAsync(path, ct);
        if (data.Length < Head + Tag || data[0] != Version) throw new InvalidDataException("Belge dosyası bozuk.");
        var content = new byte[data.Length - Head - Tag];
        try
        {
            using var aes = new AesGcm(SecretKey(), Tag);
            aes.Decrypt(data.AsSpan(1, Nonce), data.AsSpan(Head, content.Length), data.AsSpan(Head + content.Length), content, Aad(tenantId, key));
        }
        catch (AuthenticationTagMismatchException ex)
        {
            throw new InvalidDataException("Belge dosyası çözülemedi.", ex);
        }
        return content;
    }

    public Task DeleteAsync(string key, CancellationToken ct)
    {
        var path = DiskFiles.Resolve(_opt.BasePath, key);
        if (File.Exists(path)) File.Delete(path);
        return Task.CompletedTask;
    }

    public IEnumerable<string> KeysOlderThan(DateTime utc) => DiskFiles.KeysOlderThan(_opt.BasePath, utc);

    private byte[] SecretKey()
    {
        var key = new byte[48];
        return Convert.TryFromBase64String(_opt.Key, key, out var length) && length == 32
            ? key[..32]
            : throw new InvalidDataException("Documents:Key 32 baytlık base64 anahtar olmalı.");
    }

    private static byte[] Aad(Guid tenantId, string key) => Encoding.UTF8.GetBytes($"{tenantId:N}/{key}");
}
