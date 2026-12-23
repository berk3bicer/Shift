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

    // Dosyanın uzantısı; fotoğraf değilse null. Bazı telefonlar türü boş gönderir, o zaman ada bakılır.
    public static string? ExtensionFor(string? contentType, string? fileName)
    {
        if (!string.IsNullOrWhiteSpace(contentType)) return Extensions.GetValueOrDefault(contentType.Trim());
        var ext = Path.GetExtension(fileName ?? "").ToLowerInvariant();
        return ext == ".jpeg" ? ".jpg" : IsExtension(ext) ? ext : null;
    }

    public static bool IsExtension(string ext) => Extensions.ContainsValue(ext);
}
