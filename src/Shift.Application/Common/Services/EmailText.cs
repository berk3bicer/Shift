using System.Globalization;
using System.Text.RegularExpressions;

namespace Shift.Application.Common.Services;

// E-posta büyük/küçük harfe bakılmadan aynıdır: "Ayse@Gmail.com" ile davet edilen kişi
// "ayse@gmail.com" yazarak girebilmeli. Yazarken bu biçimde saklanır; ararken eski kayıtlar
// için veritabanındaki değer de küçültülür.
public static class EmailText
{
    public const int MaxLength = 200;
    private const int MaxNameLength = 80;

    // Türkçe harf ve boşluk elle yazımda sık kaçar; böyle bir adrese e-posta gitmez.
    private static readonly Regex Address = new(@"^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]{2,}$");

    public static string Clean(string email) => email.Trim().ToLowerInvariant();

    // E-posta gönderilecek yeni adres.
    public static bool IsValid(string? email)
        => email is not null && Clean(email) is { Length: <= MaxLength } clean && Address.IsMatch(clean);

    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    // Selamdaki ad: tamamı küçük yazılmış sözcüğün baş harfi Türkçe kuralla büyür ("ismail" → "İsmail").
    // İçinde büyük harf olan sözcüğe dokunulmaz, kişi öyle yazmıştır.
    public static string Greeting(string name)
        => string.Join(' ', Name(name).Split(' ').Select(w =>
            w.Length > 0 && w == w.ToLower(Turkish) ? char.ToUpper(w[0], Turkish) + w[1..] : w));

    // Kişi ve işletme adını kayıt olan yazar, e-posta ise başkasına gider. Ada yazılmış bir adres
    // ("Ödül kazandın kotu.com") alıcının ekranında tıklanır bağlantı olmasın.
    public static string Name(string name)
    {
        var text = Regex.Replace(name, @"[\p{C}\s]+|://", " ");
        text = Regex.Replace(text, @"\.(?=\S)", ". ").Trim();
        return text.Length <= MaxNameLength ? text : text[..MaxNameLength].TrimEnd() + "…";
    }
}
