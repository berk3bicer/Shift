using System.Globalization;

namespace Shift.Application.Common.Services.Sheets;

public record FillOptions(DayCodes? DayCodes = null, bool WriteZeros = false, char DecimalSeparator = ',');

// Önizleme ve dosya aynı plandan çıkar. Blockers doluysa dosya verilmez.
public record FillPlan(
    IReadOnlyList<RowMatch> Rows, IReadOnlyList<Guid> MissingPeople, IReadOnlyList<CellWrite> Writes,
    IReadOnlyList<string> Warnings, IReadOnlyList<string> Blockers, int UndecidedRows = 0);

public static class SheetFill
{
    // people: dosyaya girebilecek herkes (çıkarılanlar dahil; onlar excluded ile verilir).
    public static FillPlan Plan(
        SheetDocument doc, SheetMapping map, IReadOnlyList<PayrollPerson> people, FillOptions options,
        IReadOnlyDictionary<int, RowChoice>? choices = null, IReadOnlySet<Guid>? excluded = null)
    {
        var blockers = new List<string>();
        var warnings = new List<string>();
        var fields = map.Columns.Values.ToList();
        var identity = fields.Where(PayrollFields.IsIdentity).ToList();
        if (identity.Distinct().Count() != identity.Count) blockers.Add("Numara ya da ad iki sütuna seçilmiş.");
        if (map.Columns.Keys.Any(c => c is < 0 or >= SheetDocument.MaxColumns)
            || map.FirstRow is < 1 or > SheetDocument.MaxRows || map.HeaderRow is < 0 or > SheetDocument.MaxRows)
            throw SheetDocument.Fail("Sütun ya da satır seçimi geçersiz.");
        var hasName = fields.Contains(PayrollFields.Name) || fields.Contains(PayrollFields.FirstName) && fields.Contains(PayrollFields.LastName);
        if (!hasName && !fields.Contains(PayrollFields.Code)) blockers.Add("Ad soyad ya da personel numarası sütununu seç.");
        if (fields.Any(PayrollFields.IsDay) && options.DayCodes?.Complete != true) blockers.Add("Gün sütunları için 10 kodun hepsini yaz.");
        if (fields.Any(PayrollFields.IsMoney) && people.Any(p => p.Money is null)) blockers.Add("Avans, kesinti ve ek ödeme için ücret yetkisi gerekir.");
        if (blockers.Count > 0) return new([], [], [], warnings, blockers);

        var keys = people.Select(p => new PersonKey(p.UserId, p.FullName, p.Code)).ToList();
        IReadOnlyList<RowMatch> rows;
        IReadOnlyList<Guid> missing;
        if (RowMatcher.PersonRows(doc, map).Count == 0)
        {
            // Boş liste: kişileri biz yazarız. Numara ve ad sütunu eşli, satırlar boş olmalı.
            if (!hasName || !fields.Contains(PayrollFields.Code))
                return new([], [], [], warnings, ["Dosyada kişi yok. Kişileri yazabilmemiz için ad ve personel numarası sütunlarını seç."]);
            var listed = people.Where(p => excluded?.Contains(p.UserId) != true).ToList();
            rows = listed.Select((p, i) => new RowMatch(map.FirstRow + i, p.FullName, p.UserId)).ToList();
            missing = [];
            if (rows.Any(r => r.Row > SheetDocument.MaxRows || r.Row == map.HeaderRow || map.Columns.Keys.Any(c => doc.Text(r.Row, c).Length > 0)))
                return new([], [], [], warnings, ["Kişilerin yazılacağı satırlar boş değil. İlk kişi satırını değiştir."]);
        }
        else
            (rows, missing) = RowMatcher.Match(doc, map, keys, choices?.ToDictionary(c => c.Key, c => c.Value.UserId), excluded);

        var byId = people.ToDictionary(p => p.UserId);
        var writes = new List<CellWrite>();
        var skipped = new List<(string Reason, string Cell)>();
        foreach (var match in rows.Where(r => r.UserId is not null))
        {
            var values = PayrollFields.Values(byId[match.UserId!.Value], options.DayCodes);
            foreach (var (column, field) in map.Columns.OrderBy(c => c.Key))
            {
                if (!values.TryGetValue(field, out var value)) continue;
                var cell = doc.Cells.GetValueOrDefault((match.Row, column));
                var filled = cell?.Text.Length > 0;
                // Kimlik bilgisi yalnız boş hücreye yazılır.
                if (PayrollFields.IsIdentity(field) && filled) continue;
                object? write = value switch
                {
                    string s when s.Length == 0 => null,
                    int n when n == 0 && !filled && !options.WriteZeros => null,
                    decimal n when n == 0 && !filled && !options.WriteZeros => null,
                    _ => value
                };
                if (write is null && !filled) continue;

                var reason = cell?.IsFormula == true ? "formül var"
                    : cell?.IsDate == true && write is int or decimal ? "tarih biçimli"
                    : InMerge(doc, match.Row, column) ? "birleşik hücrenin içinde"
                    : null;
                if (reason is null) writes.Add(new(match.Row, column, write));
                else skipped.Add((reason, SheetDocument.Letter(column) + match.Row.ToString(CultureInfo.InvariantCulture)));
            }
        }

        // Yazılmayan satırda doldurulan sütunlarda eski değer: kullanıcı boşaltır ya da bırakır.
        var undecided = 0;
        rows = rows.Select(match =>
        {
            if (match.UserId is not null) return match;
            var old = map.Columns.Where(c => !PayrollFields.IsIdentity(c.Value)).Select(c => c.Key).Where(c =>
                doc.Text(match.Row, c).Length > 0 && doc.Cells[(match.Row, c)].IsFormula == false && !InMerge(doc, match.Row, c)).ToList();
            if (old.Count == 0) return match;
            var action = choices?.GetValueOrDefault(match.Row)?.Action;
            if (action == RowChoice.Clear) writes.AddRange(old.Select(c => new CellWrite(match.Row, c, null)));
            else if (action != RowChoice.Keep) undecided++;
            return match with { Stale = true };
        }).ToList();

        warnings.AddRange(skipped.GroupBy(s => s.Reason).Select(g =>
            $"{g.Count()} hücreye yazılmadı ({g.Key}): {string.Join(", ", g.Take(5).Select(x => x.Cell))}{(g.Count() > 5 ? "…" : "")}"));
        // Hepsi sıfır olduğu için yazılacak hücre kalmaması hata değildir.
        if (rows.All(r => r.UserId is null) || writes.Count == 0 && fields.All(PayrollFields.IsIdentity)) blockers.Add("Yazılacak hücre yok: eşleşen kişi ve doldurulacak sütun seç.");
        return new(rows, missing, writes, warnings, blockers, undecided);
    }

    private static bool InMerge(SheetDocument doc, int row, int column)
        => doc.Merges.Any(m => m.Contains(row, column) && (m.Row1 != row || m.Column1 != column));

    // Doldurulan satırlarda seçilmeyen sütunlarda duran sayılar geçen aydan kalmış olabilir.
    public static string? Untouched(SheetDocument doc, IReadOnlyList<TableColumn> columns, SheetMapping map, IReadOnlyList<int> rows)
    {
        var names = columns.Where(c => !map.Columns.ContainsKey(c.Index)
                && !(c.Suggestion is { } s && PayrollFields.IsIdentity(s))
                // Sıra, numara ve kimlik sütunları rakam değildir.
                && !SearchText.Fold(c.Header).Split(' ', '.', '/').Any(w => w is "sira" or "tc" or "kimlik" or "sicil" or "no" or "numarasi")
                && rows.Any(r => doc.Cells.GetValueOrDefault((r, c.Index)) is { IsFormula: false, IsDate: false } cell
                    && !PayrollCodes.IsTckn(cell.Text)
                    && decimal.TryParse(cell.Text.Trim().Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var n)
                    && n < 100_000_000))
            .Select(c => c.Header.Length == 0 ? c.Letter : c.Header.Split(" / ")[^1]).ToList();
        return names.Count == 0 ? null
            : $"{string.Join(", ", names)} sütunlarındaki değerlere dokunulmadı; geçen aydan kalmış olabilir.";
    }

    // Aynı dosyayı doldurur ve yeniden okuyarak doğrular: tek hücre tutmazsa dosya verilmez.
    public static byte[] Apply(byte[] content, SheetDocument doc, IReadOnlyList<CellWrite> writes, char decimalSeparator = ',')
    {
        if (decimalSeparator is not (',' or '.')) throw SheetDocument.Fail("Ondalık ayracı virgül ya da nokta olmalı.");
        var result = doc.Kind == SheetKind.Xlsx
            ? XlsxFile.Write(content, doc.Sheet, writes)
            : TextFile.Parse(content).Write(writes, decimalSeparator);
        var after = doc.Kind == SheetKind.Xlsx ? XlsxFile.Read(result, doc.Sheet) : TextFile.Parse(result).Document();
        Verify(doc, after, writes, decimalSeparator);
        return result;
    }

    public static void Verify(SheetDocument before, SheetDocument after, IReadOnlyList<CellWrite> writes, char decimalSeparator)
    {
        var expected = writes.ToDictionary(w => (w.Row, w.Column), w => w.Value);
        var ok = before.Cells.Keys.Concat(after.Cells.Keys).Concat(expected.Keys).Distinct().All(at =>
        {
            var actual = after.Cells.GetValueOrDefault(at)?.Text ?? "";
            if (!expected.TryGetValue(at, out var value)) return actual == (before.Cells.GetValueOrDefault(at)?.Text ?? "");
            if (before.Kind == SheetKind.Text) return actual == TextFile.Format(value, decimalSeparator);
            return value switch
            {
                null => actual.Length == 0,
                string s => actual == s,
                _ => decimal.TryParse(actual, NumberStyles.Float, CultureInfo.InvariantCulture, out var n)
                    && n == Convert.ToDecimal(value, CultureInfo.InvariantCulture)
            };
        });
        if (!ok) throw SheetDocument.Fail("Doldurulan dosya doğrulanamadı, bu yüzden verilmedi.");
    }
}
