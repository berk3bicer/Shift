namespace Shift.Application.Common.Interfaces;

// Şubenin dönen giriş-çıkış QR kodu. Kod her 20 saniyede değişir; ekran görüntüsü veya
// fotoğrafla uzaktan giriş yapılamasın diye. Token imzalıdır (HMAC), DB'de tutulmaz.
public interface IClockQrService
{
    // Şu anki geçerli kod + bir sonrakine kalan saniye.
    ClockQrToken Issue(Guid branchId);

    // Kod bu şubeye ait ve hâlâ geçerli mi? (şimdiki veya bir önceki 20 sn'lik dilim →
    // okutma sırasında kod yenilense de personel haksız yere reddedilmez.)
    bool Validate(Guid branchId, string? token);
}

public record ClockQrToken(string Token, int StepSeconds, int SecondsLeft);
