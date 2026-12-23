using System.Net;
using System.Net.Sockets;

namespace Shift.Infrastructure.Push;

// Telefon bildirimi adresini tarayıcı verir, yani kullanıcı seçer. Sunucu yalnız internetteki adreslere
// bağlanır; iç ağa, kendine ya da barındırma sağlayıcısının ayar adresine istek attırılamaz.
// Denetim bağlanma anında yapılır: yönlendirme ve sonradan değişen DNS kaydı da buradan geçer.
public static class PublicHttp
{
    public static async ValueTask<Stream> ConnectAsync(SocketsHttpConnectionContext context, CancellationToken ct)
    {
        var addresses = (await Dns.GetHostAddressesAsync(context.DnsEndPoint.Host, ct)).Where(IsPublic).ToArray();
        if (addresses.Length == 0)
            throw new HttpRequestException("Bildirim adresi internette değil, bağlanılmadı.");
        var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        try
        {
            await socket.ConnectAsync(addresses, context.DnsEndPoint.Port, ct);
            return new NetworkStream(socket, ownsSocket: true);
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }

    public static bool IsPublic(IPAddress address)
    {
        var ip = address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address;
        var b = ip.GetAddressBytes();
        if (ip.AddressFamily == AddressFamily.InterNetwork)
            return b[0] is not (0 or 10 or 127 or >= 224)
                && !(b[0] == 100 && b[1] is >= 64 and <= 127)
                && !(b[0] == 169 && b[1] == 254)
                && !(b[0] == 172 && b[1] is >= 16 and <= 31)
                && !(b[0] == 192 && (b[1] == 168 || (b[1] == 0 && b[2] == 0)))
                && !(b[0] == 198 && (b[1] == 18 || b[1] == 19));
        if (b[0] == 0 && b[1] == 0x64 && b[2] == 0xff && b[3] == 0x9b) // IPv4'ün IPv6 karşılığı
            return IsPublic(new IPAddress(b.AsSpan(12)));
        return (b[0] & 0xe0) == 0x20; // yalnız genel IPv6 aralığı (2000::/3)
    }
}
