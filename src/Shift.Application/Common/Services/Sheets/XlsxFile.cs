using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace Shift.Application.Common.Services.Sheets;

// Paketsiz .xlsx okuma ve yerinde doldurma: yalnız seçilen sayfanın XML'i yeniden yazılır.
// (Formül varsa workbook.xml'e "açılışta yeniden hesapla" işareti de konur.)
public static class XlsxFile
{
    private static readonly XNamespace Main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static readonly XNamespace RelId = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

    private const string Broken = "Dosya bozuk ya da okunamıyor. Excel'de açıp yeniden .xlsx olarak kaydet.";

    public static SheetDocument Read(byte[] content, string? sheet = null) => Guard(() =>
    {
        using var zip = Open(content);
        var book = Book.Load(zip);
        var (name, path) = book.Pick(sheet);
        var strings = book.SharedStrings is { } s
            ? Load(zip, s).Root!.Elements(Main + "si").Select(RichText).ToList()
            : [];
        var dates = book.Styles is { } st ? DateStyles(Load(zip, st)) : [];

        var cells = new Dictionary<(int, int), SheetCell>();
        var arrays = new List<SheetRange>();
        var root = Load(zip, path).Root!;
        foreach (var (row, column, c) in Cells(root))
        {
            var formula = c.Element(Main + "f");
            var v = c.Element(Main + "v")?.Value;
            var type = (string?)c.Attribute("t");
            var date = dates.Contains((int?)c.Attribute("s") ?? 0) && type is null or "n";
            var text = type switch
            {
                "s" => int.TryParse(v, out var i) && i >= 0 && i < strings.Count ? strings[i] : throw SheetDocument.Fail(Broken),
                "inlineStr" => c.Element(Main + "is") is { } inline ? RichText(inline) : "",
                "str" or "e" or "d" => v ?? "",
                "b" => v == "1" ? "DOĞRU" : "YANLIŞ",
                _ => Number(v, date)
            };
            if (text.Length > 0) SheetDocument.Check(row, column);
            if (formula is not null && (string?)formula.Attribute("t") is "array" or "dataTable" && (string?)formula.Attribute("ref") is { } area)
                arrays.Add(Range(area));
            if (text.Length > 0 || formula is not null || date)
                cells[(row, column)] = new SheetCell(text, formula is not null, date);
        }

        // Dizi formülünün kapladığı hücreler de formüldür.
        foreach (var a in arrays)
            for (var r = a.Row1; r <= Math.Min(a.Row2, SheetDocument.MaxRows); r++)
                for (var col = a.Column1; col <= Math.Min(a.Column2, SheetDocument.MaxColumns - 1); col++)
                    cells[(r, col)] = (cells.GetValueOrDefault((r, col)) ?? new SheetCell("")) with { IsFormula = true };

        var merges = root.Element(Main + "mergeCells")?.Elements(Main + "mergeCell")
            .Select(m => Range((string)m.Attribute("ref")!)).ToList() ?? [];
        return new SheetDocument(SheetKind.Xlsx, book.Sheets.Select(x => x.Name).ToList(), name, cells, merges);
    });

    public static byte[] Write(byte[] content, string sheet, IReadOnlyCollection<CellWrite> writes) => Guard(() =>
    {
        var stream = new MemoryStream();
        stream.Write(content);
        stream.Position = 0;
        bool formulas;
        Book book;
        string path;
        using (var zip = Open(content))
        {
            book = Book.Load(zip);
            path = book.Pick(sheet).Path;
            formulas = book.Sheets.Any(s => Load(zip, s.Path).Descendants(Main + "f").Any());
        }

        using (var zip = new ZipArchive(stream, ZipArchiveMode.Update, leaveOpen: true))
        {
            var doc = Load(zip, path);
            Apply(doc.Root!, writes);
            Save(zip, path, doc);
            if (formulas)
            {
                var workbook = Load(zip, book.Path);
                var calc = workbook.Root!.Element(Main + "calcPr");
                if (calc is null)
                {
                    calc = new XElement(Main + "calcPr");
                    workbook.Root.Elements().Last(e => e.Name.LocalName is "sheets" or "functionGroups" or "externalReferences" or "definedNames")
                        .AddAfterSelf(calc);
                }
                calc.SetAttributeValue("fullCalcOnLoad", "1");
                Save(zip, book.Path, workbook);
            }
        }
        return stream.ToArray();
    });

    // ── Yazma ──

    private static void Apply(XElement sheet, IReadOnlyCollection<CellWrite> writes)
    {
        var data = sheet.Element(Main + "sheetData") ?? throw SheetDocument.Fail(Broken);
        // Konumu yazılmamış satır ve hücrelere konumlarını ver: araya ekleme buna dayanır.
        foreach (var (row, column, c) in Cells(sheet).ToList())
        {
            c.SetAttributeValue("r", SheetDocument.Letter(column) + row);
            c.Parent!.SetAttributeValue("r", row);
        }

        var columnStyles = sheet.Element(Main + "cols")?.Elements(Main + "col")
            .Where(c => c.Attribute("style") is not null)
            .Select(c => (Min: (int)c.Attribute("min")!, Max: (int)c.Attribute("max")!, Style: (string)c.Attribute("style")!)).ToList() ?? [];
        var rows = new SortedList<int, XElement>();
        var previous = 0;
        foreach (var row in data.Elements(Main + "row"))
            rows[previous = (int?)row.Attribute("r") ?? previous + 1] = row;

        foreach (var group in writes.GroupBy(w => w.Row).OrderBy(g => g.Key))
        {
            if (!rows.TryGetValue(group.Key, out var row))
            {
                row = new XElement(Main + "row", new XAttribute("r", group.Key));
                var after = rows.LastOrDefault(x => x.Key < group.Key).Value;
                if (after is null) data.AddFirst(row); else after.AddAfterSelf(row);
                rows[group.Key] = row;
            }
            var cells = new SortedList<int, XElement>(row.Elements(Main + "c").ToDictionary(c => Position((string)c.Attribute("r")!).Column));
            foreach (var write in group)
            {
                if (!cells.TryGetValue(write.Column, out var cell))
                {
                    if (write.Value is null) continue;
                    cell = new XElement(Main + "c", new XAttribute("r", SheetDocument.Letter(write.Column) + write.Row));
                    var style = (string?)row.Attribute("customFormat") is "1" or "true" ? (string?)row.Attribute("s") : null;
                    style ??= columnStyles.FirstOrDefault(s => s.Min <= write.Column + 1 && write.Column + 1 <= s.Max).Style;
                    if (style is not null) cell.SetAttributeValue("s", style);
                    var after = cells.LastOrDefault(x => x.Key < write.Column).Value;
                    if (after is null) row.AddFirst(cell); else after.AddAfterSelf(cell);
                    cells[write.Column] = cell;
                    row.Attribute("spans")?.Remove();
                }
                Set(cell, write.Value);
            }
        }
    }

    // Biçim (s) korunur; yalnız değer değişir.
    private static void Set(XElement cell, object? value)
    {
        cell.Elements().Where(e => e.Name.LocalName is "f" or "v" or "is").ToList().ForEach(e => e.Remove());
        cell.Attribute("t")?.Remove();
        if (value is null) return;
        if (value is string text)
        {
            cell.SetAttributeValue("t", "inlineStr");
            var clean = new string(text.Where(c => XmlConvert.IsXmlChar(c) || char.IsSurrogate(c)).ToArray());
            cell.AddFirst(new XElement(Main + "is", new XElement(Main + "t", new XAttribute(XNamespace.Xml + "space", "preserve"), clean)));
        }
        else cell.AddFirst(new XElement(Main + "v", Convert.ToString(value, CultureInfo.InvariantCulture)));
    }

    private static void Save(ZipArchive zip, string path, XDocument doc)
    {
        using var target = zip.GetEntry(path)!.Open();
        target.SetLength(0);
        using var writer = XmlWriter.Create(target, new XmlWriterSettings { Encoding = new UTF8Encoding(false), NewLineHandling = NewLineHandling.Entitize });
        doc.Save(writer);
    }

    // ── Okuma ──

    // Zip başlığındaki boyuta güvenilmez: her parça açılarak sayılır.
    private static ZipArchive Open(byte[] content)
    {
        var zip = new ZipArchive(new MemoryStream(content), ZipArchiveMode.Read);
        if (zip.Entries.Count > 1000 || zip.Entries.Select(e => e.FullName).Distinct().Count() != zip.Entries.Count)
            throw SheetDocument.Fail(Broken);
        if (zip.Entries.Any(e => e.FullName.EndsWith("vbaProject.bin", StringComparison.OrdinalIgnoreCase)))
            throw SheetDocument.Fail(SheetDocument.MacroMessage);
        var buffer = new byte[64 * 1024];
        long total = 0;
        foreach (var entry in zip.Entries)
        {
            using var s = entry.Open();
            for (int n; (n = s.Read(buffer)) > 0;)
                if ((total += n) > SheetDocument.MaxUnpackedBytes) throw SheetDocument.Fail("Dosya açılınca çok büyüyor (en çok 30 MB).");
        }
        return zip;
    }

    private static XDocument Load(ZipArchive zip, string path)
    {
        using var s = (zip.GetEntry(path) ?? throw SheetDocument.Fail(Broken)).Open();
        using var reader = XmlReader.Create(s, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
        return XDocument.Load(reader, LoadOptions.PreserveWhitespace);
    }

    private record Book(string Path, IReadOnlyList<(string Name, string Path, bool Hidden)> Sheets, string? SharedStrings, string? Styles)
    {
        public static Book Load(ZipArchive zip)
        {
            var path = Relations(zip, "").FirstOrDefault(r => r.Type == "officeDocument").Target ?? throw SheetDocument.Fail(Broken);
            var workbook = XlsxFile.Load(zip, path).Root!;
            if (workbook.Name != Main + "workbook")
                throw SheetDocument.Fail("Bu Excel biçimi desteklenmiyor. \"Excel Çalışma Kitabı (.xlsx)\" olarak kaydet.");
            var relations = Relations(zip, path).ToList();
            var sheets = workbook.Element(Main + "sheets")!.Elements(Main + "sheet")
                .Select(s => (Sheet: s, Relation: relations.FirstOrDefault(r => r.Id == (string?)s.Attribute(RelId + "id"))))
                .Where(x => x.Relation.Type == "worksheet")
                .Select(x => ((string)x.Sheet.Attribute("name")!, x.Relation.Target, (string?)x.Sheet.Attribute("state") is "hidden" or "veryHidden"))
                .ToList();
            return sheets.Count == 0
                ? throw SheetDocument.Fail("Dosyada çalışma sayfası yok.")
                : new Book(path, sheets, relations.FirstOrDefault(r => r.Type == "sharedStrings").Target,
                    relations.FirstOrDefault(r => r.Type == "styles").Target);
        }

        public (string Name, string Path) Pick(string? name)
        {
            var found = name is null ? Sheets.OrderBy(s => s.Hidden).First() : Sheets.FirstOrDefault(s => s.Name == name);
            return found.Name is null ? throw SheetDocument.Fail("Seçilen sayfa dosyada yok.") : (found.Name, found.Path);
        }
    }

    private static IEnumerable<(string Id, string Type, string Target)> Relations(ZipArchive zip, string part)
    {
        var slash = part.LastIndexOf('/') + 1;
        var (folder, file) = (part[..slash], part[slash..]);
        return XlsxFile.Load(zip, $"{folder}_rels/{file}.rels").Root!.Elements()
            .Where(r => (string?)r.Attribute("TargetMode") != "External")
            .Select(r =>
            {
                var target = (string)r.Attribute("Target")!;
                var type = (string)r.Attribute("Type")!;
                return ((string)r.Attribute("Id")!, type[(type.LastIndexOf('/') + 1)..], target.StartsWith('/') ? target[1..] : folder + target);
            });
    }

    private static IEnumerable<(int Row, int Column, XElement Cell)> Cells(XElement sheet)
    {
        var row = 0;
        foreach (var r in sheet.Element(Main + "sheetData")?.Elements(Main + "row") ?? [])
        {
            row = (int?)r.Attribute("r") ?? row + 1;
            var column = -1;
            foreach (var c in r.Elements(Main + "c"))
            {
                column = (string?)c.Attribute("r") is { } at ? Position(at).Column : column + 1;
                yield return (row, column, c);
            }
        }
    }

    private static (int Row, int Column) Position(string at)
    {
        var match = Regex.Match(at, "^([A-Z]{1,3})([0-9]{1,7})$");
        if (!match.Success) throw SheetDocument.Fail(Broken);
        var column = match.Groups[1].Value.Aggregate(0, (n, c) => n * 26 + (c - 'A' + 1)) - 1;
        return (int.Parse(match.Groups[2].Value), column);
    }

    private static SheetRange Range(string area)
    {
        var parts = area.Split(':');
        var (a, b) = (Position(parts[0]), Position(parts[^1]));
        return new SheetRange(a.Row, a.Column, b.Row, b.Column);
    }

    // Paylaşılan ya da satır içi metin; okunuş (rPh) parçaları alınmaz.
    private static string RichText(XElement item)
        => string.Concat(item.Elements(Main + "t").Concat(item.Elements(Main + "r").Elements(Main + "t")).Select(t => t.Value));

    private static string Number(string? v, bool date)
    {
        if (string.IsNullOrEmpty(v)) return "";
        if (!double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var n)) return v;
        if (date && n is >= 1 and < 2958466) return DateTime.FromOADate(n).ToString("dd.MM.yyyy", CultureInfo.InvariantCulture);
        return Math.Abs(n) < 1e15 ? ((decimal)n).ToString(CultureInfo.InvariantCulture) : v;
    }

    // Tarih biçimli hücre stillerinin sıra numaraları.
    private static HashSet<int> DateStyles(XDocument styles)
    {
        var custom = styles.Root!.Element(Main + "numFmts")?.Elements(Main + "numFmt")
            .Where(f => Regex.IsMatch(Regex.Replace((string)f.Attribute("formatCode")!, "\"[^\"]*\"|\\[[^\\]]*\\]|\\\\.", ""), "[dy]", RegexOptions.IgnoreCase))
            .Select(f => (int)f.Attribute("numFmtId")!).ToHashSet() ?? [];
        return (styles.Root.Element(Main + "cellXfs")?.Elements(Main + "xf") ?? [])
            .Select((x, i) => (i, Format: (int?)x.Attribute("numFmtId") ?? 0))
            .Where(x => x.Format is >= 14 and <= 17 or 22 || custom.Contains(x.Format))
            .Select(x => x.i).ToHashSet();
    }

    // Bozuk zip ya da XML anlaşılır hata olur.
    private static T Guard<T>(Func<T> work)
    {
        try { return work(); }
        catch (Exception e) when (e is InvalidDataException or XmlException or ArgumentException or NullReferenceException
            or FormatException or OverflowException or IOException or NotSupportedException)
        {
            throw SheetDocument.Fail(Broken);
        }
    }
}
