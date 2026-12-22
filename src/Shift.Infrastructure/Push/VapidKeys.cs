using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Shift.Application.Common.Interfaces;
using WebPush;

namespace Shift.Infrastructure.Push;

// VAPID anahtarları: önce yapılandırma (Push:PublicKey / Push:PrivateKey / Push:Subject, canlıda
// ortam değişkeni). Yoksa yerel geliştirme için bir kez üretilip `.vapid.json` dosyasına yazılır
// (dosya git'e girmez). Canlıda anahtarlar MUTLAKA yapılandırmayla verilmeli, yoksa her
// dağıtımda aboneler geçersiz kalır.
public class VapidKeys : IVapidKeys
{
    public string PublicKey { get; }
    public string PrivateKey { get; }
    public string Subject { get; }

    public VapidKeys(IConfiguration config)
    {
        Subject = config["Push:Subject"] ?? "mailto:noreply@example.com"; // Apple yerel (.local/localhost) adresleri reddedebilir
        var pub = config["Push:PublicKey"];
        var priv = config["Push:PrivateKey"];
        if (string.IsNullOrWhiteSpace(pub) || string.IsNullOrWhiteSpace(priv))
        {
            var path = Path.Combine(Directory.GetCurrentDirectory(), ".vapid.json");
            if (File.Exists(path))
            {
                var saved = JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(path));
                pub = saved?["public"]; priv = saved?["private"];
            }
            if (string.IsNullOrWhiteSpace(pub) || string.IsNullOrWhiteSpace(priv))
            {
                var k = VapidHelper.GenerateVapidKeys();
                pub = k.PublicKey; priv = k.PrivateKey;
                File.WriteAllText(path, JsonSerializer.Serialize(new Dictionary<string, string> { ["public"] = pub, ["private"] = priv }));
            }
        }
        PublicKey = pub!;
        PrivateKey = priv!;
    }
}
