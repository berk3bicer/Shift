using System.Globalization;
using System.Text;

namespace Shift.Application.Common.Services.Sheets;

// csv / txt. Yazarken yalnız değişen alanların yeri değiştirilir: ayraç, kodlama, BOM,
// satır sonu ve dokunulmayan her karakter aynen kalır.
public class TextFile
{
    private readonly record struct Field(int Start, int End, string Value);

    private readonly string _text;
    private readonly Encoding _encoding;
    private readonly bool _bom;
    private readonly List<List<Field>> _rows;

    public char Delimiter { get; }
    public string EncodingName => _encoding.CodePage == 1254 ? "Windows-1254" : _bom ? "UTF-8 (BOM)" : "UTF-8";

    private TextFile(string text, Encoding encoding, bool bom, char delimiter, List<List<Field>> rows)
        => (_text, _encoding, _bom, Delimiter, _rows) = (text, encoding, bom, delimiter, rows);

    public static TextFile Parse(byte[] content)
    {
        var bom = content.AsSpan().StartsWith((ReadOnlySpan<byte>)[0xEF, 0xBB, 0xBF]);
        var body = content.AsSpan(bom ? 3 : 0).ToArray();
        if (Array.IndexOf(body, (byte)0) >= 0)
            throw SheetDocument.Fail("Bu dosya metin ya da .xlsx değil. CSV (UTF-8) ya da .xlsx olarak kaydedip yükle.");
        var (text, encoding) = Decode(body, bom);

        // Satırların çoğunu bölen ayraç; eşitlikte sıradaki öncelik.
        var best = new[] { ';', '\t', '|', ',' }
            .Select(d => (Delimiter: d, Rows: Split(text, d)))
            .Select(x => (x.Delimiter, x.Rows, Score: x.Rows.Count(r => r.Count > 1)))
            .MaxBy(x => x.Score);
        if (best.Score == 0 || best.Score * 2 < best.Rows.Count(r => r.Any(f => f.Value.Length > 0)))
            throw SheetDocument.Fail("Ayraç bulunamadı. Sabit genişlikli metin desteklenmiyor: noktalı virgüllü CSV ya da .xlsx yükle.");
        return new TextFile(text, encoding, bom, best.Delimiter, best.Rows);
    }

    private static (string, Encoding) Decode(byte[] body, bool bom)
    {
        // Yalnız ASCII ise Türkiye'deki programların beklediği 1254 sayılır.
        if (bom || body.Any(b => b > 127))
        {
            try { return (new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(body), new UTF8Encoding(false)); }
            catch (DecoderFallbackException)
            {
                if (bom) throw SheetDocument.Fail("Dosyanın karakter kodlaması okunamadı.");
            }
        }
        var turkish = CodePagesEncodingProvider.Instance.GetEncoding(1254, EncoderFallback.ExceptionFallback, DecoderFallback.ExceptionFallback)!;
        var text = turkish.GetString(body);
        return turkish.GetBytes(text).AsSpan().SequenceEqual(body)
            ? (text, turkish)
            : throw SheetDocument.Fail("Dosyanın karakter kodlaması okunamadı.");
    }

    private static List<List<Field>> Split(string text, char delimiter)
    {
        var rows = new List<List<Field>>();
        var i = 0;
        while (i < text.Length)
        {
            var row = new List<Field>();
            while (true)
            {
                var start = i;
                var value = new StringBuilder();
                if (i < text.Length && text[i] == '"')
                    for (i++; i < text.Length; i++)
                    {
                        if (text[i] != '"') value.Append(text[i]);
                        else if (i + 1 < text.Length && text[i + 1] == '"') value.Append(text[++i]);
                        else { i++; break; }
                    }
                while (i < text.Length && text[i] != delimiter && text[i] is not ('\r' or '\n')) value.Append(text[i++]);
                row.Add(new Field(start, i, value.ToString()));
                if (i < text.Length && text[i] == delimiter) { i++; continue; }
                break;
            }
            if (i < text.Length) i += text[i] == '\r' && i + 1 < text.Length && text[i + 1] == '\n' ? 2 : 1;
            rows.Add(row);
        }
        return rows;
    }

    public SheetDocument Document()
    {
        var cells = new Dictionary<(int, int), SheetCell>();
        for (var r = 0; r < _rows.Count; r++)
            for (var c = 0; c < _rows[r].Count; c++)
            {
                if (_rows[r][c].Value.Length == 0) continue;
                SheetDocument.Check(r + 1, c);
                cells[(r + 1, c)] = new SheetCell(_rows[r][c].Value);
            }
        return new SheetDocument(SheetKind.Text, ["Metin"], "Metin", cells, []);
    }

    // Hücrede görünecek yazı. "=" gibi başlayan metin Excel'de formül olmasın diye ' alır.
    public static string Format(object? value, char decimalSeparator) => value switch
    {
        null => "",
        string s => s.Length > 0 && "=+-@\t\r\n".Contains(s[0]) ? "'" + s : s,
        decimal d => d.ToString("0.##", CultureInfo.InvariantCulture).Replace('.', decimalSeparator),
        _ => Convert.ToString(value, CultureInfo.InvariantCulture)!
    };

    public byte[] Write(IReadOnlyCollection<CellWrite> writes, char decimalSeparator)
    {
        var newline = _text.Contains("\r\n") ? "\r\n" : _text.Contains('\n') ? "\n" : _text.Contains('\r') ? "\r" : "\r\n";
        string Quote(string s, bool quoted) => quoted || s.IndexOfAny([Delimiter, '"', '\r', '\n']) >= 0
            ? "\"" + s.Replace("\"", "\"\"") + "\"" : s;

        // Dosyada olan satırlar: sondan başa değiştirilir ki konumlar kaymasın.
        var edits = new List<(int Start, int End, string Text)>();
        foreach (var row in writes.Where(w => w.Row <= _rows.Count).GroupBy(w => w.Row))
        {
            var fields = _rows[row.Key - 1];
            var extra = new StringBuilder();
            var last = fields.Count - 1;
            foreach (var w in row.OrderBy(w => w.Column))
            {
                var value = Format(w.Value, decimalSeparator);
                if (w.Column < fields.Count)
                {
                    var f = fields[w.Column];
                    edits.Add((f.Start, f.End, Quote(value, f.End > f.Start && _text[f.Start] == '"')));
                }
                else if (value.Length > 0)
                {
                    extra.Append(Delimiter, w.Column - last).Append(Quote(value, false));
                    last = w.Column;
                }
            }
            if (extra.Length > 0) edits.Add((fields[^1].End, fields[^1].End, extra.ToString()));
        }

        var result = new StringBuilder(_text);
        // Aynı konumda (boş son alan) önce ekleme, sonra alanın kendisi uygulanır.
        foreach (var (start, end, value) in edits.OrderBy(e => e.Start).Reverse())
            result.Remove(start, end - start).Insert(start, value);

        var added = writes.Where(w => w.Row > _rows.Count).ToList();
        if (added.Count > 0)
        {
            var ended = _text.EndsWith('\n') || _text.EndsWith('\r');
            var lines = Enumerable.Range(_rows.Count + 1, added.Max(w => w.Row) - _rows.Count).Select(r =>
            {
                var values = added.Where(w => w.Row == r).ToDictionary(w => w.Column, w => Quote(Format(w.Value, decimalSeparator), false));
                var width = Math.Max(_rows[^1].Count, values.Keys.DefaultIfEmpty(-1).Max() + 1);
                return string.Join(Delimiter, Enumerable.Range(0, width).Select(c => values.GetValueOrDefault(c, "")));
            });
            if (!ended) result.Append(newline);
            result.Append(string.Join(newline, lines));
            if (ended) result.Append(newline);
        }

        try
        {
            var bytes = _encoding.GetBytes(result.ToString());
            return _bom ? [0xEF, 0xBB, 0xBF, .. bytes] : bytes;
        }
        catch (EncoderFallbackException)
        {
            throw SheetDocument.Fail("Bir ad dosyanın karakter kodlamasında yazılamıyor. Dosyayı UTF-8 CSV ya da .xlsx olarak kaydet.");
        }
    }
}
