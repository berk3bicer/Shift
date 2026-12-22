using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Interfaces;

namespace Shift.Infrastructure.Authentication;

// Token biçimi: "{dilim}.{imza}". dilim = unix saniye / 20; imza = HMAC-SHA256(tenant|şube|dilim)
// kısaltılmış, base64url. Anahtar: ClockQr:Key, yoksa Jwt:Key (sunucuda kalır).
public class ClockQrService : IClockQrService
{
    public const int StepSeconds = 20;

    private readonly byte[] _key;
    private readonly ITenantProvider _tenant;
    private readonly TimeProvider _clock;

    public ClockQrService(IConfiguration config, ITenantProvider tenant, TimeProvider? clock = null)
    {
        var key = config["ClockQr:Key"] ?? config["Jwt:Key"]
            ?? throw new InvalidOperationException("QR imza anahtarı yapılandırılmamış.");
        _key = Encoding.UTF8.GetBytes(key);
        _tenant = tenant;
        _clock = clock ?? TimeProvider.System;
    }

    public ClockQrToken Issue(Guid branchId)
    {
        var now = _clock.GetUtcNow().ToUnixTimeSeconds();
        var step = now / StepSeconds;
        var left = (int)(StepSeconds - now % StepSeconds);
        return new ClockQrToken($"{step}.{Sign(branchId, step)}", StepSeconds, left);
    }

    public bool Validate(Guid branchId, string? token)
    {
        if (string.IsNullOrWhiteSpace(token)) return false;
        var parts = token.Split('.');
        if (parts.Length != 2 || !long.TryParse(parts[0], out var step)) return false;

        var current = _clock.GetUtcNow().ToUnixTimeSeconds() / StepSeconds;
        if (step != current && step != current - 1) return false;

        var expected = Encoding.UTF8.GetBytes(Sign(branchId, step));
        var given = Encoding.UTF8.GetBytes(parts[1]);
        return CryptographicOperations.FixedTimeEquals(expected, given);
    }

    private string Sign(Guid branchId, long step)
    {
        var data = Encoding.UTF8.GetBytes($"{_tenant.GetTenantId()}|{branchId}|{step}");
        var mac = HMACSHA256.HashData(_key, data);
        return Convert.ToBase64String(mac, 0, 12).Replace('+', '-').Replace('/', '_');
    }
}
