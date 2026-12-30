namespace Shift.Application.Common.Interfaces;

// Şubenin dönen giriş-çıkış QR kodu. Kod her 10 saniyede değişir; ekran görüntüsü veya
// fotoğrafla uzaktan giriş yapılamasın diye. Token imzalıdır (HMAC), DB'de tutulmaz.
public interface IClockQrService
{
    // Şu anki geçerli kod + bir sonrakine kalan saniye. openedBy: kodu panelden açan kişi;
    // şube ekranında null. Kodun içinde imzalı durur, okutulan kayıtta görünür.
    ClockQrToken Issue(Guid branchId, Guid? openedBy);

    // Kod bu şubeye ait ve hâlâ geçerliyse kaynağı, değilse null. (şimdiki veya önceki iki 10 sn'lik
    // dilim → okutma sırasında kod yenilense de personel haksız yere reddedilmez.)
    ClockQrSource? Read(Guid branchId, string? token);

    // İnternet yokken okutulmuş kod: süresine bakılmaz, imzası tutuyorsa ekranda göründüğü an (UTC) ve
    // kaynağı döner. Ne kadar eskiyi kabul edeceğine çağıran karar verir.
    ClockQrPast? ReadPast(Guid branchId, string? token);

    // "Mola mı, çıkış mı?" sorulurken okutulan kodun yerine geçen 2 dakikalık bilet. state: açık kaydın
    // o anki hâli; kayıtta bir işlem olduysa bilet tutmaz.
    string IssueTicket(Guid userId, Guid branchId, Guid recordId, long state, Guid? openedBy);

    // Bilet bu kişiye ve şubeye yazılmış ve süresi dolmamışsa içeriği, değilse null.
    ClockQrPass? ReadTicket(Guid userId, Guid branchId, string? ticket);
}

public record ClockQrToken(string Token, int StepSeconds, int SecondsLeft);

// OpenedBy null: şube ekranı.
public record ClockQrSource(Guid? OpenedBy);

public record ClockQrPast(DateTime At, ClockQrSource Source);

public record ClockQrPass(Guid RecordId, long State, Guid? OpenedBy);
