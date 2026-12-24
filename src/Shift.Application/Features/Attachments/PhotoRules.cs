namespace Shift.Application.Features.Attachments;

// Yüklenebilen dosyalar: yalnız fotoğraf. Sınır telefonun tam boy fotoğrafına yeter.
// Paneldeki aynı sınır: web/lib/api-client.ts MAX_PHOTO_BYTES.
public static class PhotoRules
{
    public const long MaxBytes = 15 * 1024 * 1024;

    private static readonly Dictionary<string, string> Extensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/jpeg"] = ".jpg", ["image/png"] = ".png", ["image/webp"] = ".webp", ["image/gif"] = ".gif",
        ["image/heic"] = ".heic", ["image/heif"] = ".heif"
    };

    // Bir görev ya da kontrol maddesinde duran fotoğraf sayısı (eğitim kartının kendi sınırı var).
    public const int MaxPerRecord = 20;

    // Türü yükleyen söyler, içeriğe ise dosyanın ilk baytları karar verir: fotoğraf adıyla başka dosya saklanmaz.
    public static bool LooksLikePhoto(ReadOnlySpan<byte> head)
        => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF])                                       // JPEG
        || head.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47])                                 // PNG
        || head.StartsWith("GIF8"u8)
        || (head.Length >= 12 && head.StartsWith("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8))
        || (head.Length >= 12 && head[4..8].SequenceEqual("ftyp"u8));                                    // HEIC, HEIF

    // Dosyanın uzantısı; fotoğraf değilse null. Bazı telefonlar türü boş gönderir, o zaman ada bakılır.
    public static string? ExtensionFor(string? contentType, string? fileName)
    {
        if (!string.IsNullOrWhiteSpace(contentType)) return Extensions.GetValueOrDefault(contentType.Trim());
        var ext = Path.GetExtension(fileName ?? "").ToLowerInvariant();
        return ext == ".jpeg" ? ".jpg" : IsExtension(ext) ? ext : null;
    }

    public static bool IsExtension(string ext) => Extensions.ContainsValue(ext);
}
