using System.Runtime.CompilerServices;
using System.Text.Encodings.Web;
using System.Text.Json;
using Shift.Application.Features.Setup.Sectors;

namespace Shift.Tests;

// Tanıtım sitesi sektör listelerini marketing/lib/sectors.json'dan okur; dosya katalogdan üretilir, elle yazılmaz.
// Katalog değişince: UPDATE_SECTORS=1 dotnet test tests/Shift.Tests --filter SectorSiteFile
public class SectorSiteFileTests
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    [Fact]
    public void Site_Dosyasi_Katalogla_Ayni()
    {
        var path = Path.Combine(Path.GetDirectoryName(Here())!, "..", "..", "marketing", "lib", "sectors.json");
        var now = JsonSerializer.Serialize(SectorCatalog.All, Options).ReplaceLineEndings("\n") + "\n";
        if (Environment.GetEnvironmentVariable("UPDATE_SECTORS") == "1") File.WriteAllText(path, now);
        Assert.True(File.ReadAllText(path).ReplaceLineEndings("\n") == now, "marketing/lib/sectors.json eski kaldı. Üstteki komutla yenile.");
    }

    private static string Here([CallerFilePath] string path = "") => path;
}
