namespace Shift.Application.Common.Services.Sheets;

// Columns: sütun sırası (0 = A) → PayrollFields anahtarı. Yalnız doldurulacak/eşleşecek sütunlar.
public record SheetMapping(int HeaderRow, int FirstRow, IReadOnlyDictionary<int, string> Columns)
{
    public int? Column(string field)
        => Columns.Where(c => c.Value == field).Select(c => (int?)c.Key).FirstOrDefault();
}

// Note: eşleşmedi nedeni ya da eşleşmeyle ilgili uyarı. SuggestedCode: elle eşleşen kişiye kaydedilebilecek numara.
// Stale: bu satıra yazılmıyor ama doldurulan sütunlarında eski değer var.
public record RowMatch(int Row, string Label, Guid? UserId, string? Note = null, string? SuggestedCode = null, bool Stale = false);
public record MatchResult(IReadOnlyList<RowMatch> Rows, IReadOnlyList<Guid> MissingPeople);
public record PersonKey(Guid UserId, string FullName, string? Code);

// Kullanıcının satır kararı: kişiye yaz (UserId) ya da yazma; yazılmayan satırın eski rakamını
// boşalt (clear) ya da bırak (keep). İkisi de boşsa karar henüz verilmemiştir.
public record RowChoice(Guid? UserId = null, string? Action = null)
{
    public const string Clear = "clear", Keep = "keep";
}

public static class TurkishName
{
    // "Elif Yılmaz" → "Elif Yılmaz'ın", "Ali" → "Ali'nin".
    public static string Genitive(string name)
    {
        const string vowels = "aıeiouöü";
        var lower = name.ToLower(System.Globalization.CultureInfo.GetCultureInfo("tr-TR"));
        var last = lower.LastOrDefault(vowels.Contains);
        var vowel = "aı".Contains(last) ? "ı" : "ou".Contains(last) ? "u" : "öü".Contains(last) ? "ü" : "i";
        return $"{name}'{(lower.Length > 0 && vowels.Contains(lower[^1]) ? "n" : "")}{vowel}n";
    }
}

// Satır–kişi eşleştirme: önce personel numarası, yoksa ad soyadın TAM eşleşmesi. Tahmin yok.
public static class RowMatcher
{
    public const string Excluded = "Dosyadan çıkarıldı.";

    // Başlığın altındaki, numarası ya da adı dolu satırlar.
    public static IReadOnlyList<int> PersonRows(SheetDocument doc, SheetMapping map)
    {
        var identity = map.Columns.Where(c => PayrollFields.IsIdentity(c.Value)).Select(c => c.Key).ToList();
        return Enumerable.Range(map.FirstRow, Math.Max(0, doc.LastRow - map.FirstRow + 1))
            .Where(r => r != map.HeaderRow && identity.Any(c => doc.Text(r, c).Length > 0)
                && !identity.Any(c => IsTotal(doc.Text(r, c))))
            .ToList();
    }

    private static bool IsTotal(string text)
        => SearchText.Fold(text.TrimEnd(':', ' ', '.')) is "toplam" or "genel toplam" or "ara toplam";

    private static string RowName(SheetDocument doc, SheetMapping map, int row)
    {
        string At(string field) => map.Column(field) is { } c ? doc.Text(row, c) : "";
        var full = At(PayrollFields.Name);
        return full.Length > 0 ? full : $"{At(PayrollFields.FirstName)} {At(PayrollFields.LastName)}".Trim();
    }

    // overrides: satır → kişi (null = bu satıra yazma). excluded: kullanıcının dosyadan çıkardıkları.
    public static MatchResult Match(
        SheetDocument doc, SheetMapping map, IReadOnlyList<PersonKey> people,
        IReadOnlyDictionary<int, Guid?>? overrides = null, IReadOnlySet<Guid>? excluded = null)
    {
        var codeColumn = map.Column(PayrollFields.Code);
        var byName = people.ToLookup(p => SearchText.Fold(p.FullName));
        var byCode = people.Where(p => !string.IsNullOrWhiteSpace(p.Code)).ToLookup(p => p.Code!.Trim(), StringComparer.OrdinalIgnoreCase);
        var rows = new List<RowMatch>();

        foreach (var row in PersonRows(doc, map))
        {
            var code = codeColumn is { } c ? doc.Text(row, c) : "";
            var name = RowName(doc, map, row);
            var label = name.Length > 0 ? name : code;

            if (overrides?.TryGetValue(row, out var chosen) == true)
            {
                var person = people.FirstOrDefault(p => p.UserId == chosen);
                if (chosen is not null && person is null) throw SheetDocument.Fail("Seçilen kişi listede yok.");
                var save = person is not null && code.Length is > 0 and <= PayrollCodes.MaxLength && !PayrollCodes.IsTckn(code)
                    && !byCode[code].Any() && !string.Equals(code, person.Code, StringComparison.OrdinalIgnoreCase);
                rows.Add(new(row, label, chosen, chosen is null ? "Bu satıra yazılmayacak." : null, save ? code : null));
                continue;
            }

            var numbered = code.Length > 0 ? byCode[code].ToList() : [];
            var named = name.Length > 0 ? byName[SearchText.Fold(name)].ToList() : [];
            if (numbered.Count == 1 && name.Length > 0 && named.All(p => p.UserId != numbered[0].UserId))
                rows.Add(new(row, label, null, $"{code} numarası {TurkishName.Genitive(numbered[0].FullName)}, satırda {name} yazıyor."));
            else if (numbered.Count == 1)
                rows.Add(new(row, label, numbered[0].UserId));
            else if (numbered.Count > 1)
                rows.Add(new(row, label, null, "Bu numara birden çok kişide."));
            else if (named.Count > 1)
                rows.Add(new(row, label, null, "Aynı adlı birden çok kişi var: hangisi olduğunu seç."));
            else if (named.Count == 0)
                rows.Add(new(row, label, null, "Listede eşleşen kişi yok."));
            else if (code.Length > 0 && !string.IsNullOrWhiteSpace(named[0].Code))
                rows.Add(new(row, label, null, $"Ad aynı ama numara farklı ({named[0].Code}): seçerek onayla."));
            else
                rows.Add(new(row, label, named[0].UserId));
        }

        // Aynı kişi iki satıra yazılmaz: elle seçilen satır kalır, yoksa hiçbiri.
        foreach (var twice in rows.Where(r => r.UserId is not null).GroupBy(r => r.UserId).Where(g => g.Count() > 1).ToList())
        {
            var manual = twice.Where(r => overrides?.ContainsKey(r.Row) == true).ToList();
            foreach (var r in twice.Where(r => manual.Count != 1 || r.Row != manual[0].Row))
                rows[rows.IndexOf(r)] = r with { UserId = null, Note = "Bu kişi dosyada birden çok satırda: birini seç." };
        }

        var matched = rows.Where(r => r.UserId is not null).Select(r => r.UserId!.Value).ToHashSet();
        if (excluded is not null)
            rows = rows.Select(r => r.UserId is { } id && excluded.Contains(id)
                ? r with { UserId = null, Note = Excluded } : r).ToList();
        var missing = people.Where(p => !matched.Contains(p.UserId) && excluded?.Contains(p.UserId) != true).Select(p => p.UserId).ToList();
        return new(rows, missing);
    }
}
