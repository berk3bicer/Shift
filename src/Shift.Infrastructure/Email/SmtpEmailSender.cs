using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
using MimeKit.Utils;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Infrastructure.Email;

// Gerçek SMTP gönderimi — MailKit (System.Net.Mail'den daha sağlam ve bakımlı).
// Her gönderimde bağlan/gönder/kapat: düşük hacimli davet/reset e-postaları için yeterli,
// bağlantı havuzu gerekirse ileride eklenir.
public class SmtpEmailSender : IEmailSender
{
    private readonly EmailOptions _options;

    public SmtpEmailSender(EmailOptions options)
    {
        _options = options;
    }

    public async Task SendAsync(string toEmail, string subject, EmailContent body, CancellationToken ct)
    {
        var message = Build(_options, toEmail, subject, body);

        using var client = new SmtpClient();
        // StartTls (587) yaygın varsayılan; 465 verilirse MailKit Auto ile SslOnConnect'e düşer.
        await client.ConnectAsync(_options.Host, _options.Port, SecureSocketOptions.Auto, ct);
        if (!string.IsNullOrWhiteSpace(_options.User))
            await client.AuthenticateAsync(_options.User, _options.Pass, ct);
        await client.SendAsync(message, ct);
        await client.DisconnectAsync(quit: true, ct);
    }

    public static MimeMessage Build(EmailOptions options, string toEmail, string subject, EmailContent body)
    {
        var from = new MailboxAddress(options.FromName, options.FromAddress);
        var message = new MimeMessage();
        message.From.Add(from);
        message.To.Add(MailboxAddress.Parse(toEmail));
        message.Subject = subject;
        // Verilmezse sunucunun adı yazılır ("@shiftle"): geçerli alan adı olmayan kimlik spam işaretidir.
        message.MessageId = MimeUtils.GenerateMessageId(from.Domain);
        // Otomatik posta: "ofis dışındayım" cevapları dönmesin (RFC 3834).
        message.Headers.Add(HeaderId.AutoSubmitted, "auto-generated");
        message.Body = new BodyBuilder { HtmlBody = body.Html, TextBody = body.Text }.ToMessageBody();
        return message;
    }
}
