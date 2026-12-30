namespace Shift.Application.Common.Services.Overtime;

// Mesai hesabının çıktı tipleri. Calculator bunları üretir; saf veri, davranış yok.

// Bir personelin BİR haftadaki mesai kırılımı.
// İş Kanunu fazla mesaiyi haftalık hesaplar → hafta, hesabın temel birimidir.
// Ücret dönem seviyesinde hesaplanır (hafta değil) → burada ücret alanı YOK.
public record WeeklyOvertimeBreakdown(
    DateOnly WeekStart,          // Haftanın Pazartesi'si (deterministik)
    decimal TotalHours,          // O hafta çalışılan ham toplam saat
    decimal NormalHours,         // Eşiğe (45) kadar olan kısım
    decimal OvertimeHours,       // Eşik üstü (fazla mesai)
    // Fazla mesai yönetici onayı: ayar kapalıysa veya fazla mesai yoksa true. Ayar açıkken
    // onaysız haftası olan dönem kapatılamaz.
    bool Approved = true
);

// Bir personelin TÜM dönemdeki (ör. bir ay) mesai özeti.
// Haftalık kırılımların toplamı + kişi bilgisi + ücret hesabı.
public record StaffOvertimeSummary(
    Guid UserId,
    string UserFullName,
    decimal TotalHours,          // Dönemdeki tüm haftaların ham toplamı
    decimal NormalHours,         // Tüm haftaların normal saatleri toplamı
    decimal OvertimeHours,       // Tüm haftaların fazla mesai toplamı
    IReadOnlyList<WeeklyOvertimeBreakdown> Weeks,  // Hafta hafta kırılım

    // ── Ücret hesabı (null = ücret tanımsız, hesaplanamadı) ──
    // Personelin pozisyonu yoksa ya da pozisyonun HourlyRate'i null'sa, hepsi null.
    // null ≠ 0: 0 "bedava çalıştı"/"prim yok" der (yanlış); null "ücret girilmemiş" der (doğru).
    decimal? AppliedHourlyRate,  // Hesapta kullanılan saat ücreti (snapshot)
    decimal? OvertimeMultiplier, // Uygulanan fazla mesai çarpanı (snapshot)

    // ── Gece / hafta sonu primi (differential model) ──
    // Prim = primli vardiya saati × ücret × (çarpan − 1). Çarpan TÜM vardiyaya uygulanır
    // (vardiya gece penceresine değiyorsa / hafta sonuna düşüyorsa, o vardiyanın tüm
    // saatleri primli). Taban ücretin ÜSTÜNE eklenir; fazla mesai ekseninden bağımsız.
    // Ücret varsa ama çarpan 1.0 ise prim = 0 (gerçek sıfır), ücret yoksa null.
    decimal? NightPremium,       // Gece primi (çarpan−1 farkı)
    decimal? WeekendPremium,     // Hafta sonu primi (çarpan−1 farkı)
    decimal? HolidayPremium,     // Resmi tatil primi (çarpan−1 farkı; HolidayCalendar)

    decimal? GrossAmount         // Brüt = normal×ücret + fazla×ücret×fazlaÇarpan + gecePrim + haftaSonuPrim + tatilPrim
)
{
    // Aynı hesabın gün gün hali (puantaj cetveli). Yalnız çıkışı girilmiş kayıtlar.
    public IReadOnlyList<WorkedDay> Days { get; init; } = [];

    // Günleri oluşturan tek tek kayıtlar: şube payı ve onayın neye verildiği buradan okunur. Dışarı gönderilmez.
    [System.Text.Json.Serialization.JsonIgnore]
    public IReadOnlyList<WorkedEntry> Entries { get; init; } = [];
}

// Kayıtlardan gün gün döküm. Bütün ayda da tek şubede de aynı kural.
public static class WorkedDays
{
    public static decimal Total(IEnumerable<WorkedEntry> entries) => Round((decimal)entries.Sum(e => e.Minutes) / 60m);

    public static IReadOnlyList<WorkedDay> Of(IEnumerable<WorkedEntry> entries, decimal total)
    {
        var list = new List<WorkedDay>();
        decimal sum = 0, shown = 0;
        foreach (var g in entries.GroupBy(e => e.Day).OrderBy(g => g.Key))
        {
            var minutes = g.Sum(e => e.Minutes);
            sum += (decimal)minutes / 60m;
            var hours = Round(sum) - shown;
            shown += hours;
            list.Add(new WorkedDay(g.Key, (int)Math.Round(minutes, MidpointRounding.AwayFromZero), g.Sum(e => e.BreakMinutes),
                g.Min(e => e.In), g.Max(e => e.Out), g.Count(), hours));
        }
        // Toplam, haftaların yuvarlanmışından gelir; kalan yüzde bir saatler son güne yazılır.
        if (list.Count > 0) list[^1] = list[^1] with { Hours = list[^1].Hours + total - shown };
        return list;
    }

    private static decimal Round(decimal v) => Math.Round(v, 2, MidpointRounding.AwayFromZero);
}

// In/Out gerçek saatlerdir, Minutes ücrete esas (mola düşülmüş) süredir.
public record WorkedEntry(DateOnly Day, Guid BranchId, DateTime In, DateTime Out, double Minutes, int BreakMinutes);

// Hours: günlerin toplamı dönem toplamına kuruşu kuruşuna eşittir (yuvarlama farkı günlere dağılır).
// Day: girişin günü. FirstIn/LastOut gerçek saatlerdir; dakikalar ücrete esas süredir.
public record WorkedDay(DateOnly Day, int PaidMinutes, int BreakMinutes, DateTime FirstIn, DateTime LastOut, int Records, decimal Hours = 0);