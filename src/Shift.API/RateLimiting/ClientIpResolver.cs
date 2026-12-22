using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace Shift.API.RateLimiting;

// Rate limit anahtarı: gerçek kullanıcının IP'si. Panel, API'yi kendi sunucusundan çağırır;
// bağlantı IP'si kullanılsaydı BÜTÜN işletmeler tek limiti paylaşırdı. Panel, kullanıcının
// IP'sini X-Client-Ip ile bildirir. Bu başlık yalnız GÜVENİLEN çağırandan kabul edilir, yoksa
// herkes sahte IP yazıp limiti aşabilirdi:
//   • Bff:SharedSecret tanımlıysa → X-Bff-Secret eşleşmeli (canlı ortam)
//   • tanımlı değilse             → yalnız aynı makineden gelen istek (geliştirme)
public static class ClientIpResolver
{
    public const string ClientIpHeader = "X-Client-Ip";
    public const string SecretHeader = "X-Bff-Secret";

    public static string Resolve(HttpContext context, string? sharedSecret)
    {
        var remote = context.Connection.RemoteIpAddress;
        var trusted = string.IsNullOrEmpty(sharedSecret)
            ? remote is not null && IPAddress.IsLoopback(remote)
            : SecretMatches(context.Request.Headers[SecretHeader].ToString(), sharedSecret);

        if (trusted && IPAddress.TryParse(context.Request.Headers[ClientIpHeader].ToString(), out var client))
            return Key(client);
        return remote is null ? "unknown" : Key(remote);
    }

    // IPv6'da bir abone 2^64 adrese sahiptir → /64 bloğu tek istemci sayılır.
    private static string Key(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (ip.AddressFamily != System.Net.Sockets.AddressFamily.InterNetworkV6) return ip.ToString();
        var bytes = ip.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return new IPAddress(bytes) + "/64";
    }

    private static bool SecretMatches(string given, string expected)
        => CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given), Encoding.UTF8.GetBytes(expected));
}
