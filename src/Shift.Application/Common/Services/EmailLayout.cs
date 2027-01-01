using System.Net;
using System.Text.RegularExpressions;

namespace Shift.Application.Common.Services;

// Bir e-postanın iki hâli: tasarımlı HTML ve onu göstermeyen programlar için düz metin.
public record EmailContent(string Html, string Text);

// Uygulamadan çıkan her e-postanın ortak kalıbı: logo, başlık, metin, tek düğme, dipnot.
// E-posta programları <style> ve flex desteklemez: düzen tabloyla, stil satır içinde yazılır.
// name yoksa (kendimize giden haber) selam ve "yanıtlayabilirsin" satırı yazılmaz.
// Renkler web/app/globals.css ile aynı. Parametreler DÜZ METİNDİR, kaçış burada yapılır.
public static class EmailLayout
{
    private const string Ink = "#1c1713", InkSoft = "#3a322b", Muted = "#6b635a";
    private const string Canvas = "#faf8f5", Line = "#eae5de", Primary = "#2e1e16", OnPrimary = "#fbf4ea";
    private const string Font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    private const string Reply = "Takıldığın bir yer olursa bu e-postayı yanıtlayabilirsin.";

    private const string Site = "https://shiftle.com.tr";
    private const string Privacy = Site + "/kvkk";
    private const string PrivacyLabel = "KVKK Aydınlatma Metni";

    public static EmailContent Build(
        AppUrlOptions app, string title, string? name, IReadOnlyList<string> paragraphs,
        string button, string link, string note, bool privacyLink = false)
    {
        List<string> lines = name is null ? [.. paragraphs] : [$"Merhaba {EmailText.Greeting(name)},", .. paragraphs];
        var reply = name is null ? "" : Reply;
        // Adını ve e-postasını işletmesi giren kişi, hesap açmadan metne ulaşabilsin (davet).
        var privacy = privacyLink ? $"""<br><a href="{Privacy}" style="color:{Muted}">{PrivacyLabel}</a>""" : "";
        var body = string.Concat(lines.Select(p =>
            $"""<p style="margin:0 0 16px;{Font};font-size:16px;line-height:25px;color:{InkSoft}">{T(p)}</p>"""));

        // Gizli özet satırı YOK: görünmeyen metin spam süzgeçlerinde eksi puandır.
        var html = $"""
            <!DOCTYPE html>
            <html lang="tr">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <meta name="color-scheme" content="light">
            <meta name="supported-color-schemes" content="light">
            <title>{E(title)}</title>
            </head>
            <body style="margin:0;padding:0;background-color:{Canvas}">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{Canvas}">
            <tr><td align="center" style="padding:32px 16px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
            <tr><td style="padding:0 0 20px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="padding-right:10px"><img src="{E(app.Page("/icon-192x192.png"))}" width="36" height="36" alt="" style="display:block;border:0;border-radius:8px"></td>
            <td style="{Font};font-size:20px;line-height:36px;font-weight:700;color:{Ink}">Shiftle</td>
            </tr></table>
            </td></tr>
            <tr><td bgcolor="#ffffff" style="padding:32px 28px;border:1px solid {Line};border-radius:14px">
            <h1 style="margin:0 0 20px;{Font};font-size:23px;line-height:31px;font-weight:700;color:{Ink};word-break:break-word">{T(title)}</h1>
            {body}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr>
            <td align="center" bgcolor="{Primary}" style="border-radius:10px"><a href="{E(link)}" style="display:block;padding:15px 20px;{Font};font-size:16px;line-height:22px;font-weight:600;color:{OnPrimary};text-decoration:none">{E(button)}</a></td>
            </tr></table>
            <p style="margin:0 0 20px;{Font};font-size:14px;line-height:21px;color:{Muted}">{T(note)}</p>
            <p style="margin:0;padding-top:20px;border-top:1px solid {Line};{Font};font-size:13px;line-height:20px;color:{Muted}">Düğme çalışmazsa bu adresi tarayıcına yapıştır:<br><a href="{E(link)}" style="color:{Muted};word-break:break-all">{E(link)}</a></p>
            </td></tr>
            <tr><td style="padding:20px 4px 0;{Font};font-size:13px;line-height:20px;color:{Muted}">{(reply.Length == 0 ? "" : $"{T(reply)}<br>")}<a href="{Site}" style="color:{Muted}">shiftle.com.tr</a>{privacy}</td></tr>
            </table>
            </td></tr>
            </table>
            </body>
            </html>
            """;

        var text = $"{title}\n\n{string.Join("\n\n", lines)}\n\n{button}:\n{link}\n\n{note}\n\n{(name is null ? "" : $"{Reply}\n\n")}Shiftle\n{Site}\n{(privacyLink ? $"{PrivacyLabel}: {Privacy}\n" : "")}";
        return new EmailContent(html, text);
    }

    private static string E(string s) => WebUtility.HtmlEncode(s);

    // Görünen metin: "e-posta" satır sonunda tireden bölünmesin.
    private static string T(string s)
        => Regex.Replace(E(s), @"\be-posta\w*", "<span style=\"white-space:nowrap\">$0</span>", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
}
