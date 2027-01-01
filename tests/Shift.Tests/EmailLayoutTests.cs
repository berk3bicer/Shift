using Shift.Application.Common;
using Shift.Application.Common.Services;

namespace Shift.Tests;

// Bütün e-postaların ortak kalıbı.
public class EmailLayoutTests
{
    private static EmailContent Build(string name = "Ayşe") => EmailLayout.Build(
        new AppUrlOptions("https://app.example/"), "Kafe <b>& Co</b>", name, ["Birinci.", "İkinci."],
        "Şifremi belirle", "https://app.example/davet/abc123", "7 gün geçerli.");

    [Fact]
    public void Html_Logo_Dugme_Ve_Yedek_Baglanti_Tasir_Dili_Turkcedir()
    {
        var html = Build().Html;
        Assert.Contains("<html lang=\"tr\">", html);
        Assert.Contains("src=\"https://app.example/icon-192x192.png\"", html);
        Assert.Equal(2, html.Split("href=\"https://app.example/davet/abc123\"").Length - 1); // düğme + yedek
        Assert.DoesNotContain("display:none", html); // gizli metin spam işaretidir
    }

    [Fact]
    public void Html_Kullanici_Metnini_Kacislar_Duz_Metin_Oldugu_Gibi_Kalir()
    {
        var mail = Build("<img src=x>");
        Assert.DoesNotContain("<img src=x>", mail.Html);
        Assert.DoesNotContain("<b>&", mail.Html);
        Assert.Contains("Kafe <b>& Co</b>", mail.Text);
        Assert.Contains("\nhttps://app.example/davet/abc123\n", mail.Text);
        Assert.DoesNotContain("<p", mail.Text);
    }

    [Theory]
    [InlineData("berke bicer", "Berke Bicer")]
    [InlineData("ismail ışık", "İsmail Işık")]
    [InlineData("Ali McDonald", "Ali McDonald")]
    [InlineData("AYŞE  yılmaz", "AYŞE Yılmaz")]
    public void Selamda_Kucuk_Yazilmis_Adin_Bas_Harfi_Turkce_Buyur(string typed, string shown)
        => Assert.Contains($"Merhaba {shown},", Build(typed).Text);

    [Fact]
    public void Alt_Bilgide_Site_Adresi_Vardir()
    {
        var mail = Build();
        Assert.Contains("href=\"https://shiftle.com.tr\"", mail.Html);
        Assert.Contains("https://shiftle.com.tr", mail.Text);
    }

    [Fact]
    public void Kvkk_Baglantisi_Yalniz_Istenince_Eklenir()
    {
        var invite = EmailLayout.Build(
            new AppUrlOptions("https://app.example/"), "Davet", "Ayşe", ["Birinci."],
            "Şifremi belirle", "https://app.example/davet/abc123", "7 gün geçerli.", privacyLink: true);
        Assert.Contains("href=\"https://shiftle.com.tr/kvkk\"", invite.Html);
        Assert.Contains("KVKK Aydınlatma Metni: https://shiftle.com.tr/kvkk", invite.Text);
        Assert.DoesNotContain("/kvkk", Build().Html);
        Assert.DoesNotContain("/kvkk", Build().Text);
    }

    [Fact]
    public void Posta_Kimligi_Gonderen_Alan_Adini_Tasir()
    {
        var m = Shift.Infrastructure.Email.SmtpEmailSender.Build(
            new Shift.Infrastructure.Email.EmailOptions { FromAddress = "bilgi@ornek.test" }, "kisi@ornek.test", "Konu", Build());
        Assert.EndsWith("@ornek.test", m.MessageId);
        Assert.Equal("auto-generated", m.Headers[MimeKit.HeaderId.AutoSubmitted]);
    }
}
