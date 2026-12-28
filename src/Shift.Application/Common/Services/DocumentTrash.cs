namespace Shift.Application.Common.Services;

// İstek boyunca diske yazılan ve silinecek belge dosyaları. Disk işlemleri veritabanıyla aynı işlemde
// olamaz: DocumentCleanupBehavior, işlem sonuçlandıktan SONRA uygular.
public class DocumentTrash
{
    public List<string> Written { get; } = [];    // istek başarısız olursa silinir
    public List<string> Obsolete { get; } = [];   // istek kalıcılaşınca silinir
}
