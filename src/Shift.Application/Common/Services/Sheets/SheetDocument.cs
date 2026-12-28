namespace Shift.Application.Common.Services.Sheets;

// Yüklenen dosyanın okunmuş hali. Satır 1'den, sütun 0'dan (A) başlar.
// Dosya yalnız bellekte işlenir: hiçbir yere yazılmaz ve loglanmaz (içinde TC kimlik olabilir).
public record SheetCell(string Text, bool IsFormula = false, bool IsDate = false);
public record SheetRange(int Row1, int Column1, int Row2, int Column2)
{
    public bool Contains(int row, int column) => row >= Row1 && row <= Row2 && column >= Column1 && column <= Column2;
}
public enum SheetKind { Xlsx, Text }

public record SheetDocument(
    SheetKind Kind, IReadOnlyList<string> Sheets, string Sheet,
    IReadOnlyDictionary<(int Row, int Column), SheetCell> Cells, IReadOnlyList<SheetRange> Merges)
{
    public const int MaxBytes = 2 * 1024 * 1024;
    public const int MaxUnpackedBytes = 30 * 1024 * 1024;
    public const int MaxColumns = 200;
    public const int MaxRows = 2000;

    public int LastRow { get; } = Cells.Where(c => c.Value.Text.Length > 0).Select(c => c.Key.Row).DefaultIfEmpty(0).Max();
    public int LastColumn { get; } = Cells.Where(c => c.Value.Text.Length > 0).Select(c => c.Key.Column).DefaultIfEmpty(-1).Max();

    public string Text(int row, int column) => Cells.TryGetValue((row, column), out var c) ? c.Text.Trim() : "";

    // Birleşik hücrenin yazısı kapladığı her yerde görünür.
    public string MergedText(int row, int column)
        => Merges.FirstOrDefault(m => m.Contains(row, column)) is { } m ? Text(m.Row1, m.Column1) : Text(row, column);

    // 0 → A, 25 → Z, 26 → AA
    public static string Letter(int column)
        => column < 26 ? ((char)('A' + column)).ToString() : Letter(column / 26 - 1) + Letter(column % 26);

    public static SheetDocument Read(byte[] content, string fileName, string? sheet = null)
    {
        if (content.Length == 0) throw Fail("Dosya boş.");
        if (content.Length > MaxBytes) throw Fail("Dosya en çok 2 MB olabilir.");
        if (fileName.EndsWith(".xlsm", StringComparison.OrdinalIgnoreCase)) throw Fail(MacroMessage);
        if (content.AsSpan().StartsWith((ReadOnlySpan<byte>)[0xD0, 0xCF, 0x11, 0xE0]))
            throw Fail("Bu eski Excel biçimi (ya da parolalı dosya). Dosyayı Excel'de açıp .xlsx olarak parolasız kaydet, sonra yükle.");
        return content.AsSpan().StartsWith("PK"u8) ? XlsxFile.Read(content, sheet) : TextFile.Parse(content).Document();
    }

    internal const string MacroMessage = "Makrolu dosya (.xlsm) kabul edilmiyor. .xlsx olarak kaydedip yükle.";

    internal static InvalidOperationException Fail(string message) => new(message);

    internal static void Check(int row, int column)
    {
        if (row > MaxRows) throw Fail($"Dosyada en çok {MaxRows} satır olabilir.");
        if (column >= MaxColumns) throw Fail($"Dosyada en çok {MaxColumns} sütun olabilir.");
    }
}

// Value: null (hücreyi boşalt), string, int ya da decimal.
public record CellWrite(int Row, int Column, object? Value);
