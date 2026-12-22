using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Checklists;

public record ChecklistItemInput(
    string Text, ChecklistItemKind Kind = ChecklistItemKind.Check, string? Unit = null, decimal? Min = null, decimal? Max = null);

// Şablon oluşturma ve güncellemenin ortak alanları (kurallar tek yerde).
public interface IChecklistInput
{
    ChecklistType Type { get; }
    string Name { get; }
    IReadOnlyList<ChecklistItemInput> Items { get; }
    int Days { get; }             // 0. bit Pazartesi … 6. bit Pazar; 0 = elle başlatılır
    Guid? BranchId { get; }       // null = bütün şubeler
    Guid? PositionId { get; }     // null = o vardiyadaki herkes
    TimeOnly? DueTime { get; }    // null = açılışta ilk vardiyadan 1 saat sonra, diğerlerinde son vardiyanın bitişi
    bool NotifyMissed { get; }
    bool InLogbook { get; }       // hijyen defterinde görünsün
}

public class ChecklistInputValidator<T> : AbstractValidator<T> where T : IChecklistInput
{
    public ChecklistInputValidator()
    {
        RuleFor(x => x.Type).IsInEnum();
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Liste adı zorunlu.")
            .MaximumLength(200).WithMessage("Liste adı en çok 200 karakter olabilir.");
        RuleFor(x => x.Days).InclusiveBetween(0, 127).WithMessage("Gün seçimi geçersiz.");
        RuleFor(x => x.Items)
            .NotEmpty().WithMessage("Kontrol listesi en az bir madde içermeli.")
            .Must(i => i is null || i.Count <= 60).WithMessage("Bir listede en çok 60 madde olabilir.");
        RuleForEach(x => x.Items).ChildRules(i =>
        {
            i.RuleFor(x => x.Text)
                .NotEmpty().WithMessage("Madde metni boş olamaz.")
                .MaximumLength(500).WithMessage("Madde metni en çok 500 karakter olabilir.");
            i.RuleFor(x => x.Kind).IsInEnum();
            i.RuleFor(x => x.Unit).MaximumLength(10).WithMessage("Birim en çok 10 karakter olabilir.");
            i.RuleFor(x => x.Min).InclusiveBetween(-9_999_999m, 9_999_999m).WithMessage("Sınır değeri çok büyük.");
            i.RuleFor(x => x.Max).InclusiveBetween(-9_999_999m, 9_999_999m).WithMessage("Sınır değeri çok büyük.");
            i.RuleFor(x => x).Must(x => x.Min is null || x.Max is null || x.Min <= x.Max)
                .WithMessage("En az değeri, en çok değerinden büyük olamaz.");
        });
    }
}

public static class ChecklistInputs
{
    public static async Task ApplyAsync(IShiftDbContext db, Checklist list, IChecklistInput r, CancellationToken ct)
    {
        if (r.BranchId is { } b && !await db.Branches.AnyAsync(x => x.Id == b, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        if (r.PositionId is { } p && !await db.Positions.AnyAsync(x => x.Id == p, ct))
            throw new InvalidOperationException("Pozisyon bulunamadı.");
        list.Type = r.Type;
        list.Name = r.Name.Trim();
        list.Days = r.Days;
        list.BranchId = r.BranchId;
        list.PositionId = r.PositionId;
        list.DueTime = r.DueTime;
        list.NotifyMissed = r.NotifyMissed;
        list.InLogbook = r.InLogbook;
    }

    public static List<ChecklistItem> Items(IChecklistInput r) => r.Items.Select((i, n) => new ChecklistItem
    {
        Text = i.Text.Trim(),
        Kind = i.Kind,
        Unit = i.Kind == ChecklistItemKind.Number && !string.IsNullOrWhiteSpace(i.Unit) ? i.Unit.Trim() : null,
        Min = i.Kind == ChecklistItemKind.Number ? i.Min : null,
        Max = i.Kind == ChecklistItemKind.Number ? i.Max : null,
        SortOrder = n
    }).ToList();

    // Bugün açılmış ama henüz kimsenin dokunmadığı turlar: şablon değişince güvenle yenilenebilir.
    public static async Task<List<ChecklistRun>> UntouchedAsync(IShiftDbContext db, Guid checklistId, DateOnly today, CancellationToken ct)
        => await db.ChecklistRuns.Include(x => x.Items)
            .Where(x => x.ChecklistId == checklistId && x.RunDate >= today && x.CompletedAt == null
                && !x.Items.Any(i => i.IsChecked || i.IsSkipped || db.ChecklistReadings.Any(m => m.ChecklistRunItemId == i.Id)
                    || db.Attachments.Any(a => a.OwnerType == AttachmentOwnerType.ChecklistRunItem && a.OwnerId == i.Id)))
            .ToListAsync(ct);
}
