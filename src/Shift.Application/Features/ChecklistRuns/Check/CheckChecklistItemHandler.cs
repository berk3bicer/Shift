using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.ChecklistRuns.Comment;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ChecklistRuns.Check;

// Çekirdek aksiyon. İşaretleme = "kim + ne zaman" otomatik damga (token'dan). Tüm
// maddeler işaretlenince (ya da nedeniyle atlanınca) çalıştırma OTOMATİK tamamlanır; bir madde geri sökülürse
// tamamlanma geri alınır (giriş/çıkış simetrisi — Kanban Done reopen ile aynı mantık).
public class CheckChecklistItemHandler
    : IRequestHandler<CheckChecklistItemCommand, CheckChecklistItemResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public CheckChecklistItemHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<CheckChecklistItemResult> Handle(
        CheckChecklistItemCommand request, CancellationToken ct)
    {
        // Çalıştırmayı maddeleriyle çek (tenant filtreli).
        var run = await _db.ChecklistRuns
            .Include(r => r.Items)
            .FirstOrDefaultAsync(r => r.Id == request.RunId, ct);

        if (run is null)
            throw new InvalidOperationException("Kontrol listesi çalıştırması bulunamadı.");

        var item = run.Items.FirstOrDefault(i => i.Id == request.ItemId);
        if (item is null)
            throw new InvalidOperationException("Madde bu çalıştırmada bulunamadı.");

        Measurements.EnsureOpen(run.InLogbook, run.RunDate);

        var now = DateTime.UtcNow;

        // ── Madde durumu + "kim/ne zaman" damgası ──
        if (request.IsChecked && item.Kind == ChecklistItemKind.Number && request.Value is null)
            throw new InvalidOperationException("Önce değeri yaz.");
        if (request.IsChecked && item.Kind == ChecklistItemKind.Photo && !await _db.Attachments.AnyAsync(
                a => a.OwnerType == AttachmentOwnerType.ChecklistRunItem && a.OwnerId == item.Id, ct))
            throw new InvalidOperationException("Önce fotoğraf ekle.");

        item.IsChecked = request.IsChecked;
        item.IsSkipped = request.Skip;
        item.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        item.Value = null;
        if (request.IsChecked && item.Kind == ChecklistItemKind.Number)
        {
            item.Value = Math.Round(request.Value!.Value, 2);
            await RecordAsync(run, item, now, ct);
        }
        if (request.IsChecked || request.Skip)
        {
            item.CheckedByUserId = _currentUser.GetUserId();
            item.CheckedAt = now;
        }
        else
        {
            // İşaret kaldırıldı → kim/ne zaman izini de temizle (tutarlılık).
            item.CheckedByUserId = null;
            item.CheckedAt = null;
        }

        // ── Çalıştırma tamamlanması: tüm maddeler işaretliyse otomatik tamamla ──
        var allChecked = run.Items.All(i => i.IsChecked || i.IsSkipped);
        var skipped = run.Items.Count(i => i.IsSkipped);

        if (allChecked && run.CompletedAt is null)
        {
            run.CompletedAt = now;
            run.CompletedByUserId = _currentUser.GetUserId();
            await Notifier.AddToManagersAsync(_db, run.BranchId, run.CompletedByUserId, Permission.Checklists, NotificationType.ChecklistCompleted,
                $"{run.ChecklistName} kontrol listesi tamamlandı{(skipped > 0 ? $", {skipped} madde atlandı" : "")}.{CommentChecklistItemHandler.Summary(run.Items)}", run.Id, ct);
        }
        else if (!allChecked && run.CompletedAt is not null)
        {
            // Tamamlanmış çalıştırmada bir madde geri söküldü → tamamlanmayı geri al.
            run.CompletedAt = null;
            run.CompletedByUserId = null;
        }

        run.UpdatedAt = now;
        await _db.SaveChangesAsync(ct);

        return new CheckChecklistItemResult(
            run.Id,
            run.Items.Count(i => i.IsChecked || i.IsSkipped),
            run.Items.Count,
            run.CompletedAt is not null);
    }

    // Ölçüm deftere ayrı satır olarak girer. Sınır dışıysa kayıt yine alınır, yöneticiye haber gider;
    // sınır içine dönmeden tekrar ölçülürse aynı haber ikinci kez gitmez.
    private async Task RecordAsync(ChecklistRun run, ChecklistRunItem item, DateTime now, CancellationToken ct)
    {
        var value = item.Value!.Value;
        var isOut = Measurements.IsOut(value, item.Min, item.Max);
        var wasOut = await _db.ChecklistReadings.Where(r => r.ChecklistRunItemId == item.Id)
            .OrderByDescending(r => r.CreatedAt).Select(r => r.IsOut).FirstOrDefaultAsync(ct);
        _db.ChecklistReadings.Add(new ChecklistReading
        {
            TenantId = run.TenantId, ChecklistRunItemId = item.Id, Value = value, IsOut = isOut,
            UserId = _currentUser.GetUserId(), CreatedAt = now
        });
        if (!isOut || wasOut) return;
        var branch = await _db.Branches.Where(b => b.Id == run.BranchId).Select(b => b.Name).FirstOrDefaultAsync(ct);
        await Notifier.AddToManagersAsync(_db, run.BranchId, _currentUser.GetUserId(), Permission.Checklists, NotificationType.LimitExceeded,
            $"{branch}: {item.Text}, ölçülen {Measurements.Format(value, item.Unit)} (sınır {Measurements.Limits(item.Min, item.Max, item.Unit)}).",
            run.Id, ct);
    }
}
