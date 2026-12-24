namespace Shift.Application.Common.Interfaces;

// Şubenin dönen giriş-çıkış QR kodu. Kod her 20 saniyede değişir; ekran görüntüsü veya
// fotoğrafla uzaktan giriş yapılamasın diye. Token imzalıdır (HMAC), DB'de tutulmaz.
public interface IClockQrService
{
    // Şu anki geçerli kod + bir sonrakine kalan saniye. openedBy: kodu panelden açan kişi;
    // şube ekranında null. Kodun içinde imzalı durur, okutulan kayıtta görünür.
    ClockQrToken Issue(Guid branchId, Guid? openedBy);

    // Kod bu şubeye ait ve hâlâ geçerliyse kaynağı, değilse null. (şimdiki veya bir önceki 20 sn'lik
    // dilim → okutma sırasında kod yenilense de personel haksız yere reddedilmez.)
    ClockQrSource? Read(Guid branchId, string? token);
}

public record ClockQrToken(string Token, int StepSeconds, int SecondsLeft);

// OpenedBy null: şube ekranı.
public record ClockQrSource(Guid? OpenedBy);
