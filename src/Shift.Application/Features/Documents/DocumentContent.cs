using System.Globalization;
using System.Text;

namespace Shift.Application.Features.Documents;

// Yüklenen dosyanın kuralları: tür uzantıdan ya da istemcinin dediğinden değil içerikten okunur.
public static class DocumentContent
{
    public const int MaxBytes = 10 * 1024 * 1024;
    public const int MaxFilesPerDocument = 5;
    public const int MaxPendingPerPerson = 10;
    public const long TenantQuotaBytes = 1024L * 1024 * 1024;
    public const string TypeMessage = "Yalnız PDF, JPEG, PNG ya da WEBP dosyası yükleyebilirsin.";
    public const string SizeMessage = "Dosya en çok 10 MB olabilir.";

    public static (string Extension, string ContentType)? Sniff(ReadOnlySpan<byte> b)
    {
        if (b.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF])) return (".jpg", "image/jpeg");
        if (b.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return (".png", "image/png");
        if (b.Length >= 12 && b.StartsWith("RIFF"u8) && b.Slice(8, 4).SequenceEqual("WEBP"u8)) return (".webp", "image/webp");
        // PDF başlığı ilk 1024 baytta olabilir; işaretlemeyle (HTML, SVG) başlayan dosya yine de alınmaz.
        var head = b[..Math.Min(b.Length, 1024)];
        if (head.IndexOf("%PDF-"u8) < 0) return null;
        var start = head.StartsWith((ReadOnlySpan<byte>)[0xEF, 0xBB, 0xBF]) ? head[3..] : head;
        foreach (var c in start)
        {
            if (c is (byte)' ' or (byte)'\t' or (byte)'\r' or (byte)'\n') continue;
            if (c == (byte)'<') return null;
            break;
        }
        return (".pdf", "application/pdf");
    }

    // Klasör yolu, kontrol ve yön değiştirme karakterleri atılır; uzantı içerikten gelir. En çok 120.
    public static string CleanName(string? name, string extension)
    {
        var file = (name ?? "").Replace('\\', '/');
        file = file[(file.LastIndexOf('/') + 1)..];
        var clean = new StringBuilder();
        foreach (var c in file)
        {
            var category = char.GetUnicodeCategory(c);
            if (category is not (UnicodeCategory.Control or UnicodeCategory.Format or UnicodeCategory.LineSeparator
                    or UnicodeCategory.ParagraphSeparator) && c is not ('"' or '<' or '>' or ':' or '*' or '?' or '|'))
                clean.Append(c);
        }
        var stem = clean.ToString();
        var dot = stem.LastIndexOf('.');
        if (dot >= 0 && stem.Length - dot <= 6) stem = stem[..dot];
        stem = stem.Trim(' ', '.');
        var max = 120 - extension.Length;
        if (stem.Length > max) stem = stem[..(char.IsHighSurrogate(stem[max - 1]) ? max - 1 : max)].TrimEnd();
        return (stem.Length == 0 ? "belge" : stem) + extension;
    }
}
