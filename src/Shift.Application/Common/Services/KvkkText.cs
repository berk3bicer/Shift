namespace Shift.Application.Common.Services;

// Yürürlükteki KVKK metninin sürümü. Metin (marketing/app/kvkk) ya da onay cümlesi (web/lib/kvkk.ts)
// değişince üç dosyada birlikte artırılır; unutulursa panelin "kvkk:" testleri düşer.
// Eski sürümlerin metni git geçmişindedir.
public static class KvkkText
{
    public const string Version = "2026-12-23";

    // Panel, kişiye gösterdiği sürümü yollar. Eski sayfa açık kalmışsa eski metin onaylanmış sayılmaz.
    public static bool IsCurrent(string? version) => version == Version;

    public const string Error = "KVKK metnini onaylaman gerekiyor. Onayladıysan metin yenilenmiş olabilir, sayfayı yenile.";
}
