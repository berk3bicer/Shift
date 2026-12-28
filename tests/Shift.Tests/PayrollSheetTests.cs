using System.IO.Compression;
using System.Text;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Domain.Entities;

namespace Shift.Tests;

public class PayrollSheetTests
{
    private const string Ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string Rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

    // ── Örnek dosyalar ──

    private static byte[] Zip(params (string Name, string Text)[] parts)
    {
        var stream = new MemoryStream();
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true))
            foreach (var (name, text) in parts)
            {
                using var w = new StreamWriter(zip.CreateEntry(name).Open(), new UTF8Encoding(false));
                w.Write(text);
            }
        return stream.ToArray();
    }

    private static byte[] Workbook(string sheetBody, string shared = "", params (string, string)[] extra)
        => Zip([
            ("_rels/.rels", $"<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"a\" Type=\"{Rel}/officeDocument\" Target=\"/xl/workbook.xml\"/></Relationships>"),
            ("xl/_rels/workbook.xml.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                + $"<Relationship Id=\"s1\" Type=\"{Rel}/worksheet\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"s2\" Type=\"{Rel}/worksheet\" Target=\"worksheets/sheet2.xml\"/>"
                + $"<Relationship Id=\"ss\" Type=\"{Rel}/sharedStrings\" Target=\"sharedStrings.xml\"/><Relationship Id=\"st\" Type=\"{Rel}/styles\" Target=\"styles.xml\"/></Relationships>"),
            ("xl/workbook.xml", $"<workbook xmlns=\"{Ns}\" xmlns:r=\"{Rel}\"><sheets><sheet name=\"Puantaj\" sheetId=\"1\" r:id=\"s1\"/><sheet name=\"Kodlar\" sheetId=\"2\" r:id=\"s2\"/></sheets><calcPr calcId=\"1\"/></workbook>"),
            ("xl/sharedStrings.xml", $"<sst xmlns=\"{Ns}\">{shared}</sst>"),
            ("xl/styles.xml", $"<styleSheet xmlns=\"{Ns}\"><cellXfs count=\"3\"><xf numFmtId=\"0\"/><xf numFmtId=\"2\"/><xf numFmtId=\"14\"/></cellXfs></styleSheet>"),
            ("xl/worksheets/sheet1.xml", $"<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"{Ns}\">{sheetBody}</worksheet>"),
            ("xl/worksheets/sheet2.xml", $"<worksheet xmlns=\"{Ns}\"><sheetData><row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>N Normal</t></is></c></row></sheetData></worksheet>"),
            .. extra]);

    private static string Text(string at, string value) => $"<c r=\"{at}\" t=\"inlineStr\"><is><t>{value}</t></is></c>";
    private static string Col(int i) => SheetDocument.Letter(i);

    // Luca benzeri: üstte açıklama, 8–9. satırda birleşik başlık, veri 10. satırdan; F–AJ gün 1–31.
    private static byte[] Luca()
    {
        var shared = string.Concat(new[] { "ADI SOYADI", "GÜNLER", "Ayşe Yılmaz" }.Select(s => $"<si><t>{s}</t></si>"));
        string[] after = ["Çal Gün", "Ssk Gün", "İzin Gün", "Gün Top", "Eks Gün", "Eksik Gün Neden", "Fazla Mesai Saat"];
        var row8 = Text("A8", "SIRA") + "<c r=\"B8\" t=\"s\"><v>0</v></c>" + Text("C8", "T.C. KİMLİK NO") + "<c r=\"F8\" t=\"s\"><v>1</v></c>"
            + string.Concat(after.Select((t, i) => Text($"{Col(36 + i)}8", t)));
        var row9 = string.Concat(Enumerable.Range(1, 31).Select(d => $"<c r=\"{Col(4 + d)}9\"><v>{d}</v></c>"));
        var row10 = "<c r=\"A10\"><v>1</v></c><c r=\"B10\" t=\"s\"><v>2</v></c><c r=\"C10\"><v>10000000146</v></c><c r=\"D10\" s=\"2\"><v>45292</v></c>"
            + "<c r=\"F10\" s=\"1\" t=\"inlineStr\"><is><t>X</t></is></c><c r=\"AE10\" s=\"1\" t=\"inlineStr\"><is><t>H</t></is></c>"
            + "<c r=\"AJ10\" t=\"inlineStr\"><is><t>N</t></is></c><c r=\"AL10\" s=\"1\"><v>30</v></c><c r=\"AN10\"><f>SUM(AK10:AM10)</f><v>30</v></c>"
            + "<c r=\"AQ10\" s=\"1\"><v>7</v></c>";
        var merges = new[] { "A8:A9", "B8:B9", "C8:C9", "F8:AJ8" }.Concat(after.Select((_, i) => $"{Col(36 + i)}8:{Col(36 + i)}9"));
        return Workbook(
            "<cols><col min=\"37\" max=\"37\" width=\"8\" style=\"1\"/></cols><sheetData>"
            + $"<row r=\"2\">{Text("A2", "Dönem: 11/2026")}</row><row r=\"8\">{row8}</row><row r=\"9\">{row9}</row><row r=\"10\">{row10}</row>"
            + $"<row r=\"11\">{Text("B11", "MEHMET  ÇELİK")}</row><row r=\"12\">{Text("B12", "Tanınmayan Kişi")}</row></sheetData>"
            + $"<mergeCells>{string.Concat(merges.Select(m => $"<mergeCell ref=\"{m}\"/>"))}</mergeCells>",
            shared);
    }

    private static PayrollPerson Person(string name, string? code = null, PayTotals? money = null)
    {
        var days = PayrollDays.Calculate(new PayrollDaysInput(
            new(2026, 11, 1), DayOfWeek.Sunday, null, null, PayrollBasis.FullMonth, [], [], []));
        return new PayrollPerson(Guid.NewGuid(), name, code, days, 180.5m, 180m, 0m, money);
    }

    private static Dictionary<string, byte[]> Parts(byte[] zipBytes)
    {
        using var zip = new ZipArchive(new MemoryStream(zipBytes));
        return zip.Entries.ToDictionary(e => e.FullName, e =>
        {
            var m = new MemoryStream();
            using var s = e.Open();
            s.CopyTo(m);
            return m.ToArray();
        });
    }

    private static SheetMapping Suggested(TableInfo t)
        => new(t.HeaderRow, t.FirstRow, t.Columns.Where(c => c.Suggestion is not null).ToDictionary(c => c.Index, c => c.Suggestion!));

    // ── xlsx ──

    [Fact]
    public void Luca_duzeni_taninir()
    {
        var doc = SheetDocument.Read(Luca(), "puantaj.xlsx");
        var t = TableDetector.Detect(doc);
        Assert.Equal((9, 10, "Luca"), (t.HeaderRow, t.FirstRow, t.LooksLike));
        Assert.Equal(DayCodes.Luca, t.DayCodes);
        Assert.Equal(PayrollFields.Name, t.Columns[1].Suggestion);
        Assert.Null(t.Columns[2].Suggestion);                       // TC sütununa dokunulmaz
        Assert.Equal("day:1", t.Columns[5].Suggestion);
        Assert.Equal("GÜNLER / 31", t.Columns[35].Header);
        Assert.Equal(PayrollFields.Worked, t.Columns[36].Suggestion);
        Assert.Null(t.Columns[37].Suggestion);                      // SGK günü
        Assert.Equal(PayrollFields.OvertimeHours, t.Columns[42].Suggestion);
        Assert.Equal("01.01.2024", doc.Text(10, 3));
        Assert.Equal(t.HeaderKey, TableDetector.Detect(doc).HeaderKey);
    }

    [Fact]
    public void Doldurma_yalniz_sayfayi_degistirir_ve_bicimi_korur()
    {
        var input = Luca();
        var doc = SheetDocument.Read(input, "puantaj.xlsx");
        var map = Suggested(TableDetector.Detect(doc));
        var ayse = Person("Ayşe Yılmaz");
        var mehmet = Person("Mehmet Çelik");
        var plan = SheetFill.Plan(doc, map, [ayse, mehmet], new(DayCodes.Luca));
        Assert.Empty(plan.Blockers);
        Assert.Equal([ayse.UserId, mehmet.UserId, null], plan.Rows.Select(r => r.UserId));
        var output = SheetFill.Apply(input, doc, plan.Writes);
        var filled = SheetDocument.Read(output, "puantaj.xlsx");

        Assert.Equal("H", filled.Text(10, 5));                       // 1 Kasım Pazar
        Assert.Equal("", filled.Text(10, 35));                       // 31. gün: eski değer silindi
        Assert.Equal("25", filled.Text(10, 36));
        Assert.Equal("0", filled.Text(10, 42));                      // dolu hücreye sıfır yazılır
        Assert.Equal("", filled.Text(11, 42));                       // boş hücre boş kalır
        Assert.Equal("30", filled.Text(10, 37));                     // dokunulmayan sütun
        Assert.Equal("Ayşe Yılmaz", filled.Text(10, 1));
        Assert.Equal("", filled.Text(12, 36));
        Assert.True(filled.Cells[(10, 39)].IsFormula);

        var (before, after) = (Parts(input), Parts(output));
        Assert.Equal(before.Keys, after.Keys);
        foreach (var name in before.Keys.Except(["xl/worksheets/sheet1.xml", "xl/workbook.xml"]))
            Assert.Equal(before[name], after[name]);
        Assert.Contains("fullCalcOnLoad=\"1\"", Encoding.UTF8.GetString(after["xl/workbook.xml"]));
        var xml = Encoding.UTF8.GetString(after["xl/worksheets/sheet1.xml"]);
        Assert.Contains("<c r=\"F10\" s=\"1\" t=\"inlineStr\">", xml);
        Assert.Contains("<c r=\"AK10\" s=\"1\"><v>25</v>", xml);     // yeni hücre sütun biçimini alır
        Assert.Contains("<c r=\"D10\" s=\"2\"><v>45292</v>", xml);

        if (Environment.GetEnvironmentVariable("BORDRO_SAMPLE") is { } dir)   // dışarıdan karşılaştırmak için
        {
            File.WriteAllBytes(Path.Combine(dir, "once.xlsx"), input);
            File.WriteAllBytes(Path.Combine(dir, "sonra.xlsx"), output);
        }
    }

    [Fact]
    public void Formul_ve_birlesik_hucreye_yazilmaz()
    {
        var input = Workbook("<sheetData><row r=\"1\">" + Text("A1", "Ad Soyad") + Text("B1", "Çalışılan Gün") + Text("C1", "Avans") + "</row>"
            + "<row>" + "<c t=\"inlineStr\"><is><t>Ali Can</t></is></c><c><f>1+1</f><v>2</v></c></row></sheetData>");
        var doc = SheetDocument.Read(input, "a.xlsx");
        var map = Suggested(TableDetector.Detect(doc));
        var plan = SheetFill.Plan(doc, map, [Person("Ali Can", money: new(500, 0, 0))], new());
        var write = Assert.Single(plan.Writes);
        Assert.Equal((2, 2), (write.Row, write.Column));
        Assert.Contains(plan.Warnings, w => w.Contains("formül") && w.Contains("B2"));
        Assert.Equal("500", SheetDocument.Read(SheetFill.Apply(input, doc, plan.Writes), "a.xlsx").Text(2, 2));

        var merged = doc with { Merges = [new(2, 1, 2, 2)] };
        Assert.Contains(SheetFill.Plan(merged, map, [Person("Ali Can", money: new(500, 0, 0))], new()).Warnings, w => w.Contains("birleşik"));
    }

    [Fact]
    public void Ucret_yetkisi_ve_gun_kodu_olmadan_engellenir()
    {
        var doc = SheetDocument.Read(Luca(), "a.xlsx");
        var map = Suggested(TableDetector.Detect(doc));
        Assert.Contains(SheetFill.Plan(doc, map, [Person("Ayşe Yılmaz")], new()).Blockers, b => b.Contains("10 kod"));
        var money = map with { Columns = new Dictionary<int, string> { [1] = PayrollFields.Name, [36] = PayrollFields.Advance } };
        Assert.Contains(SheetFill.Plan(doc, money, [Person("Ayşe Yılmaz")], new()).Blockers, b => b.Contains("ücret yetkisi"));
    }

    [Fact]
    public void Bos_listeye_kisiler_yazilir()
    {
        var input = Workbook("<sheetData><row r=\"1\">" + Text("A1", "Sicil No") + Text("B1", "Ad") + Text("C1", "Soyad") + Text("D1", "Rapor") + "</row></sheetData>");
        var doc = SheetDocument.Read(input, "a.xlsx");
        var table = TableDetector.Detect(doc);
        Assert.Equal(PayrollFields.FirstName, table.Columns[1].Suggestion);
        var plan = SheetFill.Plan(doc, Suggested(table), [Person("Ayşe Nur Kaya", "007"), Person("Ali Can")], new(WriteZeros: true));
        var filled = SheetDocument.Read(SheetFill.Apply(input, doc, plan.Writes), "a.xlsx");
        Assert.Equal(("007", "Ayşe Nur", "Kaya", "0"), (filled.Text(2, 0), filled.Text(2, 1), filled.Text(2, 2), filled.Text(2, 3)));
        Assert.Equal("Can", filled.Text(3, 2));
    }

    // ── Eşleştirme ──

    private static SheetDocument Csv(string text) => SheetDocument.Read(Encoding.UTF8.GetBytes(text), "a.csv");

    [Fact]
    public void Eslestirme_numara_sonra_tam_ad()
    {
        var doc = Csv("Sicil No;Ad Soyad\n12;Başka Ad\n;IŞIL  İNCE\n;Ali Can\n;Ali Ca\n99;Veli Ak\n");
        var map = new SheetMapping(1, 2, new Dictionary<int, string> { [0] = PayrollFields.Code, [1] = PayrollFields.Name });
        PersonKey isil = new(Guid.NewGuid(), "Işıl İnce", null), a1 = new(Guid.NewGuid(), "Ali Can", null),
            a2 = new(Guid.NewGuid(), "Ali Can", null), veli = new(Guid.NewGuid(), "Veli Ak", "5"), zed = new(Guid.NewGuid(), "Zed", "12");
        PersonKey[] people = [isil, a1, a2, veli, zed];
        var r = RowMatcher.Match(doc, map, people);
        Assert.Equal([null, isil.UserId, null, null, null], r.Rows.Select(x => x.UserId));
        Assert.Equal("12 numarası Zed'in, satırda Başka Ad yazıyor.", r.Rows[0].Note);
        Assert.Contains("Aynı adlı", r.Rows[2].Note);
        Assert.Contains("numara farklı", r.Rows[4].Note);

        var chosen = RowMatcher.Match(doc, map, people, new Dictionary<int, Guid?> { [4] = a2.UserId, [6] = veli.UserId });
        Assert.Equal(a2.UserId, chosen.Rows.Single(x => x.Row == 4).UserId);
        Assert.Equal("99", chosen.Rows.Single(x => x.Row == 6).SuggestedCode);
        Assert.Equal([a1.UserId, zed.UserId], chosen.MissingPeople);

        var without = RowMatcher.Match(doc, map, people, excluded: new HashSet<Guid> { a1.UserId });
        Assert.Null(without.Rows[2].UserId);                           // aynı adlı öbürüne kaymaz
        Assert.DoesNotContain(a1.UserId, without.MissingPeople);

        // Başka işletmenin kişisi listede olmadığı için seçilemez.
        Assert.Throws<InvalidOperationException>(() => RowMatcher.Match(doc, map, people, new Dictionary<int, Guid?> { [2] = Guid.NewGuid() }));
    }

    [Fact]
    public void Ayni_kisi_iki_satirda_eslesmez()
    {
        var map = new SheetMapping(1, 2, new Dictionary<int, string> { [0] = PayrollFields.Name, [1] = PayrollFields.Worked });
        var r = RowMatcher.Match(Csv("Ad Soyad;Gün\nAli Can;\nali can;\n"), map, [new(Guid.NewGuid(), "Ali Can", null)]);
        Assert.All(r.Rows, x => Assert.Null(x.UserId));
    }

    [Theory]
    [InlineData("10000000146", true)]
    [InlineData("10000000147", false)]
    [InlineData("00000000000", false)]
    [InlineData("12345", false)]
    public void Tc_kimlik_taninir(string code, bool expected) => Assert.Equal(expected, PayrollCodes.IsTckn(code));

    // ── csv / txt ──

    [Theory]
    [InlineData(1254, "\r\n", ';')]
    [InlineData(65001, "\n", ';')]
    [InlineData(65001, "\r\n", '\t')]
    public void Metin_dosyasinda_yalniz_yazilan_alan_degisir(int codePage, string nl, char d)
    {
        var encoding = codePage == 1254 ? CodePagesEncodingProvider.Instance.GetEncoding(1254)! : new UTF8Encoding(false);
        string Line(params string[] f) => string.Join(d, f) + nl;
        var text = Line("Sicil No", "Ad Soyad", "Çalışılan Gün", "Toplam Saat", "Not")
            + Line("1", "\"Şule Güneş\"", "30", "", "dokunma ığ")
            + Line("2", "Ömer Işık");
        var bom = codePage == 65001 && d == '\t' ? new byte[] { 0xEF, 0xBB, 0xBF } : [];
        byte[] input = [.. bom, .. encoding.GetBytes(text)];

        var doc = SheetDocument.Read(input, "a.txt");
        var plan = SheetFill.Plan(doc, Suggested(TableDetector.Detect(doc)), [Person("Şule Güneş"), Person("Ömer Işık")], new());
        var output = SheetFill.Apply(input, doc, plan.Writes);

        var expected = Line("Sicil No", "Ad Soyad", "Çalışılan Gün", "Toplam Saat", "Not")
            + Line("1", "\"Şule Güneş\"", "25", "180,5", "dokunma ığ")
            + Line("2", "Ömer Işık", "25", "180,5");
        Assert.Equal([.. bom, .. encoding.GetBytes(expected)], output);
    }

    [Fact]
    public void Mikro_alan_adi_satiri_ve_virgul_ayracli_dosya()
    {
        var input = Encoding.UTF8.GetBytes("pt_pkod,TANIMSIZ,pt_kazanc1_tkgun,pt_kazanc6_tkgun,pt_ekkazanc1_tksaat\r\nP1,Ali,,,\r\n");
        var doc = SheetDocument.Read(input, "a.csv");
        var table = TableDetector.Detect(doc);
        Assert.Equal("Mikro", table.LooksLike);
        Assert.Equal([PayrollFields.Code, null, PayrollFields.Worked, PayrollFields.Sick, null], table.Columns.Select(c => c.Suggestion));
        var plan = SheetFill.Plan(doc, Suggested(table), [Person("Ali Can", "P1") with { TotalHours = 1 }], new(WriteZeros: true));
        Assert.EndsWith("P1,Ali,25,0,\r\n", Encoding.UTF8.GetString(SheetFill.Apply(input, doc, plan.Writes)));
    }

    [Fact]
    public void Bos_csv_listesine_satir_eklenir_ve_formul_etkisizlesir()
    {
        var input = Encoding.UTF8.GetBytes("Sicil No;Ad Soyad;Çalışılan Gün");
        var doc = SheetDocument.Read(input, "a.csv");
        var plan = SheetFill.Plan(doc, Suggested(TableDetector.Detect(doc)), [Person("=HYPERLINK(1)", "1")], new());
        Assert.EndsWith("Gün\r\n1;'=HYPERLINK(1);25", Encoding.UTF8.GetString(SheetFill.Apply(input, doc, plan.Writes)));
    }

    // ── Reddedilen dosyalar ──

    private static string Error(byte[] content, string name = "a.xlsx")
        => Assert.Throws<InvalidOperationException>(() => SheetDocument.Read(content, name)).Message;

    [Fact]
    public void Kotu_dosyalar_anlasilir_hata_verir()
    {
        Assert.Contains("eski Excel", Error([0xD0, 0xCF, 0x11, 0xE0, 0, 0], "a.xls"));
        Assert.Contains("Makrolu", Error(Luca(), "a.xlsm"));
        Assert.Contains("Makrolu", Error(Workbook("<sheetData/>", "", ("xl/vbaProject.bin", "x"))));
        Assert.Contains("bozuk", Error([.. "PK"u8, 1, 2, 3]));
        Assert.Contains("bozuk", Error(Workbook("<sheetData><row>")));
        Assert.Contains("2 MB", Error(new byte[SheetDocument.MaxBytes + 1], "a.csv"));
        Assert.Contains("30 MB", Error(Workbook("<sheetData/>", "", ("xl/bomb.bin", new string('a', SheetDocument.MaxUnpackedBytes + 1)))));
        Assert.Contains("Sabit genişlikli", Error("0001ALI CAN      30\n0002VELI AK      29\n"u8.ToArray(), "a.txt"));
        Assert.Contains("sütun", Error(Workbook($"<sheetData><row r=\"1\">{Text("GS1", "x")}</row></sheetData>")));
        Assert.Contains("satır", Error(Workbook($"<sheetData><row r=\"2001\">{Text("A2001", "x")}</row></sheetData>")));
        var dtd = Workbook("<sheetData/>", "", ("x", "x"));
        var parts = Parts(dtd).Select(p => (p.Key, p.Key == "xl/workbook.xml"
            ? "<!DOCTYPE w [<!ENTITY a \"aaaa\">]>" + Encoding.UTF8.GetString(p.Value) : Encoding.UTF8.GetString(p.Value))).ToArray();
        Assert.Contains("bozuk", Error(Zip(parts)));
    }

    [Fact]
    public void Tutmayan_dosya_dogrulamadan_gecmez()
    {
        var doc = Csv("Ad;Gün\nAli;1\n");
        Assert.Throws<InvalidOperationException>(() => SheetFill.Verify(doc, doc, [new(2, 1, 5)], ','));
    }

    [Fact]
    public void Zirve_duzeni_sutun_sirasi()
    {
        var doc = SheetDocument.Read(ZirveFile.Build([Person("Ali Can", "7")]), "z.xlsx");
        Assert.Equal(["Puantaj"], doc.Sheets);
        Assert.Equal("Personel No", doc.Text(1, 0));
        Assert.Equal(("7", "25", "5", "Ali Can"), (doc.Text(2, 0), doc.Text(2, 1), doc.Text(2, 4), doc.Text(2, 11)));
    }
}
