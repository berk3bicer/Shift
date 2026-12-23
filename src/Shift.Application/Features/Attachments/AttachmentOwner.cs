using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Attachments;

// İliştirmenin bağlanacağı sahip varlığın bu tenant'ta var olup olmadığını doğrular.
// Polimorfik sahip → tür başına doğru tabloya bakar. UploadUrl + Confirm ortak kullanır.
internal static class AttachmentOwner
{
    public static async Task<bool> ExistsAsync(
        IShiftDbContext db, AttachmentOwnerType type, Guid ownerId, CancellationToken ct)
        => type switch
        {
            AttachmentOwnerType.Task =>
                await db.Tasks.AnyAsync(t => t.Id == ownerId, ct),
            // Run item ayrı DbSet değil → sahibi ChecklistRun üzerinden ara.
            AttachmentOwnerType.ChecklistRunItem =>
                await db.ChecklistRuns.AnyAsync(r => r.Items.Any(i => i.Id == ownerId), ct),
            AttachmentOwnerType.TrainingCard =>
                await db.TrainingCards.AnyAsync(c => c.Id == ownerId && c.IsActive, ct),
            _ => false
        };

    public static string KeyPrefix(AttachmentOwnerType type, Guid ownerId)
        => $"{type.ToString().ToLowerInvariant()}/{ownerId:N}/";

    // key, bu sahip için UploadUrl'in ürettiği biçimde mi: prefiks + 32 haneli ad + fotoğraf uzantısı.
    // Yalnız prefikse bakmak yetmez: "task/<benim>/../<başkası>/foto.jpg" de onunla başlar ve
    // başka işletmenin fotoğrafını gösterir, sildirir.
    public static bool OwnsKey(AttachmentOwnerType type, Guid ownerId, string key)
    {
        var prefix = KeyPrefix(type, ownerId);
        if (!key.StartsWith(prefix, StringComparison.Ordinal)) return false;
        var name = key[prefix.Length..];
        return name.Length > 32 && Guid.TryParseExact(name[..32], "N", out _) && PhotoRules.IsExtension(name[32..]);
    }
}
