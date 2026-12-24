using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Tests;

// Gerçek e-posta ATMAZ — gönderilenleri biriktirir, test içerik/alıcı doğrular.
public class FakeEmailSender : IEmailSender
{
    public record SentEmail(string To, string Subject, string HtmlBody, string TextBody);

    public List<SentEmail> Sent { get; } = new();

    public Task SendAsync(string toEmail, string subject, EmailContent body, CancellationToken ct)
    {
        Sent.Add(new SentEmail(toEmail, subject, body.Html, body.Text));
        return Task.CompletedTask;
    }
}
