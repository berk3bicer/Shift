namespace Shift.Application.Common.Authorization;

// Pilot modu: gerçek bir işletmeyle yalnız operasyon (vardiya, görev, giriş-çıkış, puantaj) denenirken
// ücret, bordro, belge ve dosya yükleme KAPALIDIR. Kod silinmez; anahtar kapanınca hepsi geri gelir.
// Anahtar: Pilot:OperationsOnly. Varsayılan true, yani yerelde de canlıda da kapalı; açmak için Pilot__OperationsOnly=false.
// İki katmanı var: (1) AccessScope Pay, Tips ve Documents izinlerini HERKESTEN, sahipten bile alır;
// (2) bu sınıfın listesindeki istekler AccessPolicy'de topluca reddedilir.
public static class PilotMode
{
    private static bool _configured;
    private static readonly AsyncLocal<bool?> Override = new();   // testler için, yalnız kendi akışında geçerli

    public static bool Enabled => Override.Value ?? _configured;

    public static void Configure(bool enabled) => _configured = enabled;

    /// Yalnız testte: akış bitince eski değere döner.
    public static IDisposable Force(bool enabled)
    {
        var before = Override.Value;
        Override.Value = enabled;
        return new Restore(before);
    }

    private sealed class Restore(bool? before) : IDisposable
    {
        public void Dispose() => Override.Value = before;
    }

    // Bu klasörlerdeki her istek kapalıdır.
    private static readonly string[] ClosedFeatures =
    [
        "Shift.Application.Features.PayrollFiles.",   // bordro dosyası ve Excel/Zirve içe-dışa aktarma
        "Shift.Application.Features.Documents.",      // personel belgeleri
        "Shift.Application.Features.PayItems.",       // avans, kesinti, ek ödeme
        "Shift.Application.Features.Expenses.",       // işletme gideri
        "Shift.Application.Features.Tips.",           // bahşiş
    ];

    // Klasörün geri kalanı açık kalır; yalnız bunlar kapanır.
    private static readonly HashSet<string> ClosedRequests =
    [
        "SetStaffRateCommand",                // kişiye saat ücreti
        "CloseOvertimePeriodCommand",         // ay kapatıp bordro kaydı
        "UnlockOvertimeRecordCommand",
        "ListOvertimeRecordsQuery",
        "GetOvertimeRecordQuery",
        "ExportOvertimeRecordsQuery",
        "UpdatePayVisibilityCommand",
        "CreateUploadUrlCommand",             // fotoğraf ve dosya yükleme
        "ConfirmAttachmentCommand",
    ];

    public static bool Closes(object request)
    {
        if (!Enabled) return false;
        var type = request.GetType();
        if (ClosedRequests.Contains(type.Name)) return true;
        var ns = type.FullName ?? "";
        return ClosedFeatures.Any(f => ns.StartsWith(f, StringComparison.Ordinal));
    }

    public const string Message = "Bu özellik pilot sürümünde kapalı. Yalnız vardiya, görev, giriş-çıkış ve puantaj açıktır.";
}
