namespace Shift.Application.Common.Interfaces;

// Belge dosyaları: şifreli saklanır, bağlantı imzalanmaz; dosya yalnız yetki kontrolünden geçen uçtan akar.
public interface IDocumentStore
{
    // Şifreleyip yazar, depolama anahtarını döner (dosya ve kişi adı içermez).
    Task<string> SaveAsync(Guid tenantId, byte[] content, CancellationToken ct);

    // Çözüp döner. Dosya yoksa ya da bozulmuşsa InvalidDataException.
    Task<byte[]> ReadAsync(Guid tenantId, string key, CancellationToken ct);

    Task DeleteAsync(string key, CancellationToken ct);
}
