using System.Globalization;
using System.Text;

namespace Shift.Application.Common.Services;

// Türkçe arama ve eşleştirme: "karamel surubu", "Karamel Şurubu" ile aynı sayılır.
public static class SearchText
{
    private static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");

    public static string Fold(string? text)
    {
        var sb = new StringBuilder();
        foreach (var c in (text ?? "").Trim().ToLower(Tr).Normalize(NormalizationForm.FormD))
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(c == 'ı' ? 'i' : c);
        return string.Join(' ', sb.ToString().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    }
}
