using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Interfaces;

namespace Shift.Infrastructure.Authentication;

// Token biçimi: "{dilim}.{kaynak}.{imza}". dilim = unix saniye / 10; kaynak = "e" (şube ekranı) ya da
// kodu açan kişinin kimliği (base64url); imza = HMAC-SHA256(şube|dilim|kaynak) kısaltılmış, base64url.
// Şube kimliği işletmeler arasında tekildir; okutanın o şubede çalıştığına AccessPolicy bakar.
// Anahtar: ClockQr:Key, yoksa Jwt:Key (sunucuda kalır).
public class ClockQrService : IClockQrService
{
    public const int StepSeconds = 10;

    // Değişen kod iki dilim (20 sn) daha geçer: okutan telefonda sayfa yavaş açılırsa giriş reddedilmesin.
    private const int OldSteps = 2;
    public const int TicketSeconds = 120;
    private const string Screen = "e";

    private readonly byte[] _key;
    private readonly TimeProvider _clock;

    public ClockQrService(IConfiguration config, TimeProvider? clock = null)
    {
        var key = config["ClockQr:Key"] ?? config["Jwt:Key"]
            ?? throw new InvalidOperationException("QR imza anahtarı yapılandırılmamış.");
        _key = Encoding.UTF8.GetBytes(key);
        _clock = clock ?? TimeProvider.System;
    }

    public ClockQrToken Issue(Guid branchId, Guid? openedBy)
    {
        var now = _clock.GetUtcNow().ToUnixTimeSeconds();
        var step = now / StepSeconds;
        var left = (int)(StepSeconds - now % StepSeconds);
        var source = openedBy is { } id ? Url(id.ToByteArray()) : Screen;
        return new ClockQrToken($"{step}.{source}.{Sign(branchId, step, source)}", StepSeconds, left);
    }

    public ClockQrSource? Read(Guid branchId, string? token)
    {
        if (Verify(branchId, token) is not var (step, source)) return null;
        var current = _clock.GetUtcNow().ToUnixTimeSeconds() / StepSeconds;
        return step > current || step < current - OldSteps ? null : source;
    }

    public ClockQrPast? ReadPast(Guid branchId, string? token)
        => Verify(branchId, token) is var (step, source)
            ? new(DateTimeOffset.FromUnixTimeSeconds(step * StepSeconds).UtcDateTime, source) : null;

    private (long Step, ClockQrSource Source)? Verify(Guid branchId, string? token)
    {
        if (string.IsNullOrWhiteSpace(token)) return null;
        var parts = token.Split('.');
        if (parts.Length != 3 || !long.TryParse(parts[0], out var step)) return null;

        var expected = Encoding.UTF8.GetBytes(Sign(branchId, step, parts[1]));
        if (!CryptographicOperations.FixedTimeEquals(expected, Encoding.UTF8.GetBytes(parts[2]))) return null;

        // İmza tuttu: kaynağı biz yazdık.
        return (step, new ClockQrSource(Source(parts[1])));
    }

    // Bilet: "{son}.{kayıt}.{durum}.{kaynak}.{imza}". İmza "ticket|" ile başlar; QR koduyla karışmaz.
    public string IssueTicket(Guid userId, Guid branchId, Guid recordId, long state, Guid? openedBy)
    {
        var until = _clock.GetUtcNow().ToUnixTimeSeconds() + TicketSeconds;
        var body = $"{until}.{Url(recordId.ToByteArray())}.{state}.{(openedBy is { } id ? Url(id.ToByteArray()) : Screen)}";
        return $"{body}.{Sign($"ticket|{userId}|{branchId}|{body}")}";
    }

    public ClockQrPass? ReadTicket(Guid userId, Guid branchId, string? ticket)
    {
        if (string.IsNullOrWhiteSpace(ticket)) return null;
        var dot = ticket.LastIndexOf('.');
        if (dot < 0) return null;
        var body = ticket[..dot];
        var expected = Encoding.UTF8.GetBytes(Sign($"ticket|{userId}|{branchId}|{body}"));
        if (!CryptographicOperations.FixedTimeEquals(expected, Encoding.UTF8.GetBytes(ticket[(dot + 1)..]))) return null;

        var parts = body.Split('.');
        if (long.Parse(parts[0]) < _clock.GetUtcNow().ToUnixTimeSeconds()) return null;
        return new ClockQrPass(Source(parts[1])!.Value, long.Parse(parts[2]), Source(parts[3]));
    }

    private static Guid? Source(string part) => part == Screen ? null
        : new Guid(Convert.FromBase64String(part.Replace('-', '+').Replace('_', '/') + "=="));

    private string Sign(Guid branchId, long step, string source)
        => Sign($"{branchId}|{step}|{source}");

    private string Sign(string text) => Url(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(text))[..12]);

    private static string Url(byte[] data)
        => Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
