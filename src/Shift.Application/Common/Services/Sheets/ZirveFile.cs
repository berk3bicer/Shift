using Shift.Application.Common.Services.Xlsx;

namespace Shift.Application.Common.Services.Sheets;

// Zirve "Puantaj Bilgilerini Dosyadan Doldur" düzeni: 1–10 ekrandaki sıra, 11 fazla mesai, 12 ad soyad.
public static class ZirveFile
{
    public static readonly IReadOnlyList<string> Titles =
    [
        "Personel No", "Çalışma Günü", "Ulusal Bayram", "Dini Bayram", "Hafta Sonu", "Sıhhi İzin",
        "Ücretli İzin", "Yıllık İzin", "Ücretsiz İzin", "Mazeretsiz İzin", "Fazla Mesai Saati", "Ad Soyad"
    ];

    // Bir kişinin satırı, sütun sırasıyla. Gün sayıları decimal yazılır (kesir de genel biçimle görünür).
    public static IReadOnlyList<object> Values(PayrollPerson p)
    {
        var d = p.Days;
        return
        [
            p.Code ?? "", (decimal)d.WorkedDays, d.NationalDays, d.ReligiousDays, (decimal)d.RestDays, (decimal)d.SickDays,
            (decimal)d.ExcuseDays, d.AnnualDays, (decimal)d.UnpaidDays, (decimal)d.AbsentDays, p.OvertimeHours, p.FullName
        ];
    }

    public static byte[] Build(IReadOnlyList<PayrollPerson> people)
    {
        var rows = new List<IReadOnlyList<XlsxCell>> { Titles.Select(t => new XlsxCell(t, XlsxStyle.Header)).ToList() };
        rows.AddRange(people.Select(p => (IReadOnlyList<XlsxCell>)Values(p).Select(v => new XlsxCell(v)).ToList()));
        return XlsxBuilder.Build([new XlsxSheet("Puantaj", rows, Titles.Select((_, i) => i == 11 ? 28d : 15d).ToList(), 1)]);
    }
}
