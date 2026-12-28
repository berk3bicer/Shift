namespace Shift.Infrastructure.Storage;

// Diske yazan depoların ortak kuralları (fotoğraf ve belge).
internal static class DiskFiles
{
    // key'i base klasöre güvenli çöz (path traversal'a kapalı). ".." klasörün içinde kalsa da
    // reddedilir: bir kaydın anahtarı başka kaydın dosyasına çıkmasın.
    public static string Resolve(string basePath, string key)
    {
        if (key.Split('/', '\\').Contains(".."))
            throw new InvalidOperationException("Geçersiz dosya yolu.");
        var baseFull = Path.GetFullPath(basePath);
        var full = Path.GetFullPath(Path.Combine(baseFull, key));
        if (!full.StartsWith(baseFull + Path.DirectorySeparatorChar, StringComparison.Ordinal)
            && full != baseFull)
            throw new InvalidOperationException("Geçersiz dosya yolu.");
        return full;
    }

    // Aynı diskteki veritabanı durmasın. Klasör var olmalı.
    public static void EnsureFreeSpace(string basePath, int minFreeGb, string refused)
    {
        if (new DriveInfo(Path.GetFullPath(basePath)).AvailableFreeSpace < minFreeGb * 1024L * 1024 * 1024)
            throw new IOException($"Diskte {minFreeGb} GB'tan az yer kaldı, {refused}.");
    }

    // Bu andan önce yazılmış dosyaların anahtarları (yarım kalmış .tmp dosyaları dahil).
    public static IEnumerable<string> KeysOlderThan(string basePath, DateTime utc)
    {
        var root = Path.GetFullPath(basePath);
        if (!Directory.Exists(root)) return [];
        return Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories)
            .Where(f => File.GetLastWriteTimeUtc(f) < utc)
            .Select(f => Path.GetRelativePath(root, f).Replace(Path.DirectorySeparatorChar, '/'));
    }
}
