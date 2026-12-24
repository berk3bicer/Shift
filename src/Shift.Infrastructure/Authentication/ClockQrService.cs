using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Interfaces;

namespace Shift.Infrastructure.Authentication;

// Token biçimi: "{dilim}.{kaynak}.{imza}". dilim = unix saniye / 20; kaynak = "e" (şube ekranı) ya da
// kodu açan kişinin kimliği (base64url); imza = HMAC-SHA256(şube|dilim|kaynak) kısaltılmış, base64url.
// Şube kimliği işletmeler arasında tekildir; okutanın o şubede çalıştığına AccessPolicy bakar.
// Anahtar: ClockQr:Key, yoksa Jwt:Key (sunucuda kalır).
public class ClockQrService : IClockQrService
{
    public const int StepSeconds = 20;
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
        if (string.IsNullOrWhiteSpace(token)) return null;
        var parts = token.Split('.');
        if (parts.Length != 3 || !long.TryParse(parts[0], out var step)) return null;

        var current = _clock.GetUtcNow().ToUnixTimeSeconds() / StepSeconds;
        if (step != current && step != current - 1) return null;

        var expected = Encoding.UTF8.GetBytes(Sign(branchId, step, parts[1]));
        if (!CryptographicOperations.FixedTimeEquals(expected, Encoding.UTF8.GetBytes(parts[2]))) return null;

        // İmza tuttu: kaynağı biz yazdık.
        return new ClockQrSource(parts[1] == Screen ? null
            : new Guid(Convert.FromBase64String(parts[1].Replace('-', '+').Replace('_', '/') + "==")));
    }

    private string Sign(Guid branchId, long step, string source)
        => Url(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes($"{branchId}|{step}|{source}"))[..12]);

    private static string Url(byte[] data)
        => Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
