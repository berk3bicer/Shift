using System.Globalization;
using System.Text.RegularExpressions;

namespace Shift.Application.Common.Services.Sheets;

// Dosyanın hangi ayın olduğu: başlığın üstündeki yazılarda ya da dosya adında açık bir ay-yıl varsa.
public static class FileMonth
{
    private static readonly string[] Names =
        ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];

    private static readonly string Name = "(?<![a-z])(?<n>" + string.Join('|', Names) + ")";
    private const string Year = @"(?<y>20\d\d)(?!\d)", Month = "(?<m>0?[1-9]|1[0-2])";
    private const string NotInDate = @"(?<![\d./])(?<!\d-)";

    // "10/2026", "10.2026", "2026-10", "Ekim 2026", "Ekim Ayı 2026", "2026 Ekim" ve aynı ayın iki günü
    // ("01.10.2026-31.10.2026"). Tek başına gg.aa.yyyy ve yyyy-aa-gg tarihleri ay sayılmaz.
    private static readonly Regex Pattern = new(string.Join('|',
        NotInDate + Month + @"[/.]" + Year,
        NotInDate + @"(?<y>20\d\d)-(?<m>0[1-9]|1[0-2])(?![\d-])",
        Name + @"[ _-]+(?:ayi?[ _-]+)?" + Year,
        NotInDate + Year + "[ _-]+" + Name + "(?![a-z])",
        @"(?<!\d)\d{1,2}[./]" + Month + @"[./](?<y>20\d\d)\s*(?:-|–|—|ile)\s*\d{1,2}[./]\k<m>[./]\k<y>(?!\d)"), RegexOptions.Compiled);

    // Dosyada tek bir ay yazıyor ve seçilenden farklıysa o ay; birden çok farklı ay varsa bilinmez.
    public static DateOnly? Other(SheetDocument doc, int headerRow, string fileName, DateOnly month)
    {
        var texts = doc.Cells.Where(c => c.Key.Row < headerRow && !c.Value.IsDate).Select(c => c.Value.Text)
            .Append(Path.GetFileNameWithoutExtension(fileName));
        var found = texts.SelectMany(t => Pattern.Matches(SearchText.Fold(t)))
            .Select(m => new DateOnly(int.Parse(m.Groups["y"].Value, CultureInfo.InvariantCulture),
                m.Groups["n"].Success ? Array.IndexOf(Names, m.Groups["n"].Value) + 1 : int.Parse(m.Groups["m"].Value, CultureInfo.InvariantCulture), 1))
            .Distinct().ToList();
        return found.Count == 1 && found[0] != new DateOnly(month.Year, month.Month, 1) ? found[0] : null;
    }
}
