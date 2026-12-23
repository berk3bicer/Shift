namespace Shift.Application.Common.Services;

// Yürürlükteki KVKK metni ve kullanım koşullarının ortak sürümü. Metinler (marketing/app/kvkk, kosullar) ya da
// kutuların cümlesi değişince web/lib/kvkk.ts ve marketing/lib/legal.ts ile birlikte artar; unutulursa panelin "kvkk:" testleri düşer.
// Eski sürümlerin metni git geçmişindedir.
public static class KvkkText
{
    public const string Version = "2026-12-23.2";

    // Panel, kişiye gösterdiği sürümü yollar. Eski sayfa açık kalmışsa eski metin okunmuş sayılmaz.
    public static bool IsCurrent(string? version) => version == Version;

    public const string TermsError = "Kullanım koşullarını kabul etmen gerekiyor.";

    public const string Error = "KVKK metnini okuduğunu işaretlemen gerekiyor. İşaretlediysen metin yenilenmiş olabilir, sayfayı yenile.";
}
