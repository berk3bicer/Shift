using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Shift.Application.Common.Services.Sheets;

public record TableColumn(int Index, string Letter, string Header, string Sample, string? Suggestion, bool Sure = true);
public record TableInfo(
    int HeaderRow, int FirstRow, IReadOnlyList<TableColumn> Columns, string HeaderKey, string? LooksLike, DayCodes? DayCodes);

// Başlık satırı, ilk kişi satırı ve sütun önerisi. Sözlükte yalnız emin olunan başlıklar var;
// gerisi "Dokunma" (Suggestion null) kalır.
public static class TableDetector
{
    private static readonly Dictionary<string, string> Titles = new (string Field, string Names)[]
    {
        (PayrollFields.Name, "ad soyad|adı soyadı|adı ve soyadı|personel adı soyadı|personel adı|isim soyisim|ad|adı"),
        (PayrollFields.LastName, "soyad|soyadı"),
        (PayrollFields.Code, "sicil no|sicil|sicil numarası|personel no|personel numarası|personel kodu|pt_pkod"),
        (PayrollFields.Worked, "çalışılan gün|çalışma günü|çal gün|pt_kazanc1_tkgun"),
        (PayrollFields.Rest, "hafta tatili|hafta tatili günü|hafta sonu|pt_kazanc2_tkgun"),
        (PayrollFields.Holiday, "genel tatil|resmi tatil|resmi tatil günü|pt_kazanc3_tkgun"),
        (PayrollFields.National, "ulusal bayram"),
        (PayrollFields.Religious, "dini bayram"),
        (PayrollFields.Annual, "yıllık izin|pt_kazanc4_tkgun"),
        (PayrollFields.Excuse, "mazeret|mazeret izni|pt_kazanc5_tkgun"),
        (PayrollFields.Sick, "rapor|raporlu gün|sıhhi izin|hastalık izni|pt_kazanc6_tkgun"),
        (PayrollFields.Unpaid, "ücretsiz izin"),
        (PayrollFields.Absent, "gelmediği gün|devamsızlık|mazeretsiz izin"),
        (PayrollFields.HolidayWorked, "tatil mesaisi gün"),
        (PayrollFields.Actual, "yol gün|yemek gün"),
        (PayrollFields.TotalHours, "toplam saat"),
        (PayrollFields.NormalHours, "normal saat|normal çalışma saati"),
        (PayrollFields.OvertimeHours, "fazla mesai|fazla mesai saat|fazla mesai saati"),
        (PayrollFields.Advance, "avans"),
        (PayrollFields.Deduction, "kesinti"),
        (PayrollFields.Bonus, "ek ödeme")
    }.SelectMany(x => x.Names.Split('|').Select(n => (Key: Key(n), x.Field))).ToDictionary(x => x.Key, x => x.Field);

    // Noktalama ve Türkçe harf farkı sayılmaz.
    private static string Key(string text)
        => SearchText.Fold(new string(text.Select(c => char.IsLetterOrDigit(c) || c == '_' ? c : ' ').ToArray()));

    public static TableInfo Detect(SheetDocument doc, int? headerRow = null, int? firstRow = null)
    {
        if (doc.LastRow == 0) throw SheetDocument.Fail("Dosyada dolu hücre yok.");
        var width = doc.LastColumn + 1;
        var header = headerRow ?? FindHeader(doc, width);
        var above = HasUpperHeader(doc, header, width);

        var texts = Enumerable.Range(0, width).Select(c =>
        {
            var own = doc.MergedText(header, c);
            var up = above ? doc.MergedText(header - 1, c) : "";
            return (Own: own, Up: up);
        }).ToList();
        var days = Days(texts.Select(t => t.Own).ToList());
        var taken = new HashSet<string>();
        var suggestions = texts.Select((t, c) =>
        {
            var field = days.TryGetValue(c, out var day) ? PayrollFields.Day(day)
                : Titles.GetValueOrDefault(Key(t.Own)) ?? (t.Own.Length == 0 ? Titles.GetValueOrDefault(Key(t.Up)) : null);
                        // Her alan bir kez önerilir; yalnız fiilen çalışılan gün iki sütunda birden istenir (Yol Gün, Yemek Gün).
            return field is not null && (taken.Add(field) || field == PayrollFields.Actual) ? field : null;
        }).ToList();
        // "Ad" tek başınaysa ad soyaddır; yanında "Soyad" varsa yalnız ad.
        if (taken.Contains(PayrollFields.LastName))
            suggestions = suggestions.Select((s, c) => s == PayrollFields.Name && Key(texts[c].Own) is "ad" or "adi" ? PayrollFields.FirstName : s).ToList();

        var identity = Enumerable.Range(0, width).Where(c => suggestions[c] is { } s && PayrollFields.IsIdentity(s)).ToList();
        var first = firstRow ?? Enumerable.Range(header + 1, Math.Max(0, doc.LastRow - header))
            .Where(r => identity.Count == 0 ? Enumerable.Range(0, width).Any(c => doc.Text(r, c).Length > 0) : identity.Any(c => doc.Text(r, c).Length > 0))
            .DefaultIfEmpty(header + 1).First();

        var columns = texts.Select((t, c) => new TableColumn(
            c, SheetDocument.Letter(c),
            string.Join(" / ", new[] { t.Up, t.Own }.Where(x => x.Length > 0).Distinct()),
            doc.Text(first, c), suggestions[c],
            // Mikro'nun "ücretli izin" alanı yalnız yıllık izin olmayabilir: kullanıcı kontrol etsin.
            Key(t.Own) != "pt_kazanc4_tkgun")).ToList();

        var keys = texts.Select((t, c) => days.TryGetValue(c, out var day) ? PayrollFields.Day(day) : Key(t.Own)).ToList();
        var looks = keys.Any(k => k.StartsWith("pt_", StringComparison.Ordinal)) ? "Mikro"
            : days.Count > 0 && keys.Contains(Key("eksik gün neden")) && keys.Contains(Key("ssk gün")) ? "Luca"
            : null;
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('|', keys))));
        return new TableInfo(header, first, columns, hash, looks, looks == "Luca" ? DayCodes.Luca : null);
    }

    private static int FindHeader(SheetDocument doc, int width)
    {
        var last = Math.Min(doc.LastRow, 50);
        var best = Enumerable.Range(1, last).Select(r =>
        {
            var texts = Enumerable.Range(0, width).Select(c => doc.MergedText(r, c)).ToList();
            return (Row: r, Score: texts.Count(t => Titles.ContainsKey(Key(t))) + Days(texts).Count);
        }).OrderByDescending(x => x.Score).ThenByDescending(x => x.Row).First();
        return best.Score >= 2 ? best.Row
            : Enumerable.Range(1, last).Where(r => Enumerable.Range(0, width).Count(c => doc.Text(r, c).Length > 0) >= 2)
                .DefaultIfEmpty(1).First();
    }

    // İki katlı başlık: üst satırdan alt satıra inen ya da alttaki sütunları gruplayan birleşik hücre.
    private static bool HasUpperHeader(SheetDocument doc, int header, int width)
        => doc.Merges.Any(m => m.Row1 == header - 1 && (m.Row2 >= header
            || (m.Column2 > m.Column1 && Enumerable.Range(m.Column1, Math.Max(0, Math.Min(m.Column2, width - 1) - m.Column1 + 1))
                .Count(c => doc.Text(header, c).Length > 0) > 1)));

    // Gün sütunları: 1'den en az 28'e kesintisiz giden sayılar ya da ayın günleri (tarih).
    private static Dictionary<int, int> Days(IReadOnlyList<string> texts)
    {
        var found = new Dictionary<int, int>();
        for (var c = 0; c < texts.Count; c++)
        {
            if (DayOf(texts[c]) != 1) continue;
            var n = 1;
            while (n < 31 && c + n < texts.Count && DayOf(texts[c + n]) == n + 1) n++;
            if (n < 28) continue;
            for (var i = 0; i < n; i++) found[c + i] = i + 1;
            break;
        }
        return found;

        static int DayOf(string text)
            => int.TryParse(text.TrimEnd('.'), NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n
                : DateOnly.TryParseExact(text, "dd.MM.yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) ? date.Day
                : 0;
    }
}
