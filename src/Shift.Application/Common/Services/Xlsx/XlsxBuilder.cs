using System.Globalization;
using System.IO.Compression;
using System.Security;
using System.Text;
using System.Xml;

namespace Shift.Application.Common.Services.Xlsx;

public enum XlsxStyle
{
    Text = 0,
    Header = 1,   // kalın, dolgulu, ortalı
    Number = 2,
    Title = 3,
    Name = 4,         // tablo içinde metin
    Mark = 5,         // ortalı kısaltma
    NumberShaded = 6, // hafta sonu ve resmi tatil sütunu
    MarkShaded = 7,
    Count = 8,
    Total = 9,        // kalın sayı
    NumberPending = 10, // onay bekleyen kayıt: sayı kalır, yanında yıldız görünür
    MarkPending = 11
}

// Value: string, decimal, int ya da null. Metin "inline string"dir: "=" ile başlasa da formül çalışmaz.
public record XlsxCell(object? Value, XlsxStyle Style = XlsxStyle.Text);

public record XlsxSheet(
    string Name, IReadOnlyList<IReadOnlyList<XlsxCell>> Rows, IReadOnlyList<double> Widths, int FrozenRows, int FrozenColumns = 1);

// Paketsiz, küçük .xlsx yazıcı: zip içinde birkaç XML.
public static class XlsxBuilder
{
    private const string Main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string Rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private const string Kind = "application/vnd.openxmlformats-officedocument.spreadsheetml.";

    public static byte[] Build(IReadOnlyList<XlsxSheet> sheets)
    {
        using var stream = new MemoryStream();
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true))
        {
            void Add(string path, string xml)
            {
                using var writer = new StreamWriter(zip.CreateEntry(path).Open(), new UTF8Encoding(false));
                writer.Write("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" + xml);
            }

            var numbers = Enumerable.Range(1, sheets.Count).ToList();
            Add("[Content_Types].xml",
                "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                + $"<Override PartName=\"/xl/workbook.xml\" ContentType=\"{Kind}sheet.main+xml\"/>"
                + $"<Override PartName=\"/xl/styles.xml\" ContentType=\"{Kind}styles+xml\"/>"
                + string.Concat(numbers.Select(i => $"<Override PartName=\"/xl/worksheets/sheet{i}.xml\" ContentType=\"{Kind}worksheet+xml\"/>"))
                + "</Types>");
            Add("_rels/.rels", Relationships([("officeDocument", "xl/workbook.xml")]));
            Add("xl/_rels/workbook.xml.rels",
                Relationships(numbers.Select(i => ("worksheet", $"worksheets/sheet{i}.xml")).Append(("styles", "styles.xml"))));
            Add("xl/workbook.xml",
                $"<workbook xmlns=\"{Main}\" xmlns:r=\"{Rel}\"><sheets>"
                + string.Concat(sheets.Select((s, i) => $"<sheet name=\"{Escape(s.Name)}\" sheetId=\"{i + 1}\" r:id=\"rId{i + 1}\"/>"))
                + "</sheets></workbook>");
            Add("xl/styles.xml",
                $"<styleSheet xmlns=\"{Main}\">"
                + "<numFmts count=\"1\"><numFmt numFmtId=\"164\" formatCode=\"0.00&quot;*&quot;\"/></numFmts>"
                + "<fonts count=\"3\"><font><sz val=\"10\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"10\"/><name val=\"Calibri\"/></font>"
                + "<font><b/><sz val=\"13\"/><name val=\"Calibri\"/></font></fonts>"
                + "<fills count=\"5\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill>"
                + "<fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFE8E2D9\"/><bgColor indexed=\"64\"/></patternFill></fill>"
                + "<fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFF5F2EC\"/><bgColor indexed=\"64\"/></patternFill></fill>"
                + "<fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFFBE6C2\"/><bgColor indexed=\"64\"/></patternFill></fill></fills>"
                + "<borders count=\"2\"><border><left/><right/><top/><bottom/><diagonal/></border>"
                + $"<border>{Line("left")}{Line("right")}{Line("top")}{Line("bottom")}<diagonal/></border></borders>"
                + "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs>"
                + "<cellXfs count=\"12\">" + Format() + Format(1, 2, 1, center: true) + Format(0, 0, 1, 2) + Format(2) + Format(0, 0, 1)
                + Format(0, 0, 1, center: true) + Format(0, 3, 1, 2) + Format(0, 3, 1, center: true) + Format(0, 0, 1, 1) + Format(1, 0, 1, 2)
                + Format(0, 4, 1, 164) + Format(0, 4, 1, center: true) + "</cellXfs>"
                + "<cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>");
            for (var i = 0; i < sheets.Count; i++)
                Add($"xl/worksheets/sheet{i + 1}.xml", Sheet(sheets[i]));
        }
        return stream.ToArray();
    }

    private static string Line(string side) => $"<{side} style=\"thin\"><color rgb=\"FFD5CCBE\"/></{side}>";

    // Sıra XlsxStyle ile aynıdır.
    private static string Format(int font = 0, int fill = 0, int border = 0, int number = 0, bool center = false)
        => $"<xf numFmtId=\"{number}\" fontId=\"{font}\" fillId=\"{fill}\" borderId=\"{border}\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\""
            + (center ? " applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>" : "/>");

    private static string Relationships(IEnumerable<(string Type, string Target)> items)
        => "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
            + string.Concat(items.Select((x, i) => $"<Relationship Id=\"rId{i + 1}\" Type=\"{Rel}/{x.Type}\" Target=\"{x.Target}\"/>"))
            + "</Relationships>";

    private static string Sheet(XlsxSheet sheet)
    {
        var ci = CultureInfo.InvariantCulture;
        var sb = new StringBuilder($"<worksheet xmlns=\"{Main}\"><sheetPr><pageSetUpPr fitToPage=\"1\"/></sheetPr>");
        sb.Append("<sheetViews><sheetView workbookViewId=\"0\">");
        sb.Append($"<pane xSplit=\"{sheet.FrozenColumns}\" ySplit=\"{sheet.FrozenRows}\" topLeftCell=\"{Column(sheet.FrozenColumns)}{sheet.FrozenRows + 1}\" activePane=\"bottomRight\" state=\"frozen\"/>");
        sb.Append("</sheetView></sheetViews><cols>");
        for (var i = 0; i < sheet.Widths.Count; i++)
            sb.Append($"<col min=\"{i + 1}\" max=\"{i + 1}\" width=\"{sheet.Widths[i].ToString(ci)}\" customWidth=\"1\"/>");
        sb.Append("</cols><sheetData>");
        for (var r = 0; r < sheet.Rows.Count; r++)
        {
            sb.Append($"<row r=\"{r + 1}\">");
            for (var c = 0; c < sheet.Rows[r].Count; c++)
            {
                var cell = sheet.Rows[r][c];
                var at = $"r=\"{Column(c)}{r + 1}\" s=\"{(int)cell.Style}\"";
                if (cell.Value is decimal or int)
                    sb.Append($"<c {at}><v>{Convert.ToString(cell.Value, ci)}</v></c>");
                else if (cell.Value is string text && text.Length > 0)
                    sb.Append($"<c {at} t=\"inlineStr\"><is><t xml:space=\"preserve\">{Escape(text)}</t></is></c>");
                else
                    sb.Append($"<c {at}/>");
            }
            sb.Append("</row>");
        }
        sb.Append("</sheetData><pageMargins left=\"0.3\" right=\"0.3\" top=\"0.4\" bottom=\"0.4\" header=\"0.2\" footer=\"0.2\"/>");
        sb.Append("<pageSetup paperSize=\"9\" orientation=\"landscape\" fitToWidth=\"1\" fitToHeight=\"0\"/></worksheet>");
        return sb.ToString();
    }

    // 0 → A, 25 → Z, 26 → AA
    private static string Column(int index)
        => index < 26 ? ((char)('A' + index)).ToString() : Column(index / 26 - 1) + Column(index % 26);

    // XML'de yeri olmayan denetim karakterleri dosyayı bozar.
    private static string Escape(string text)
        => SecurityElement.Escape(new string(text.Where(c => XmlConvert.IsXmlChar(c) || char.IsSurrogate(c)).ToArray()))!;
}
