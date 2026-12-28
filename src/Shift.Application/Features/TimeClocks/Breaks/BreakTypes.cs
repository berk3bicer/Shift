using System.Globalization;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Breaks;

public record BreakTypeDto(Guid Id, string Name, int Minutes, BreakDeduction Deduction);

public record BreakTypeInput(Guid? Id, string Name, int Minutes, BreakDeduction Deduction);

// Listenin son hâli: sıra dizinin sırasıdır, listede olmayan tür pasif olur.
public record SaveBreakTypesCommand(IReadOnlyList<BreakTypeInput> Items) : IRequest;

public class SaveBreakTypesValidator : AbstractValidator<SaveBreakTypesCommand>
{
    public const int Max = 6;
    private static readonly CompareInfo Turkish = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;

    public SaveBreakTypesValidator()
    {
        RuleFor(x => x.Items).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Mola kaydını tamamen kapatmak için Molaları da kaydet seçeneğini kaldır.")
            .Must(i => i.Count <= Max).WithMessage($"En fazla {Max} mola türü olabilir.")
            .Must(i => i.All(t => t is not null)).WithMessage("Geçersiz mola türü.")
            .Must(i => !i.Select((a, n) => i.Skip(n + 1).Any(b => Same(a.Name, b.Name))).Any(d => d))
            .WithMessage("Aynı adda iki mola türü olamaz.")
            .Must(i => i.Where(t => t.Id != null).GroupBy(t => t.Id).All(g => g.Count() == 1)).WithMessage("Geçersiz mola türü.");
        RuleForEach(x => x.Items).ChildRules(t =>
        {
            t.RuleFor(x => x.Name).Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Mola türünün adını yaz.")
                .Must(n => (n?.Trim().Length ?? 0) <= 40).WithMessage("Mola türünün adı en fazla 40 karakter olabilir.");
            t.RuleFor(x => x.Minutes).InclusiveBetween(1, 240).WithMessage("Mola süresi 1 ile 240 dakika arasında olmalı.");
            t.RuleFor(x => x.Deduction).IsInEnum().WithMessage("Geçersiz kesinti seçimi.");
        });
    }

    private static bool Same(string? a, string? b)
        => Turkish.Compare((a ?? "").Trim(), (b ?? "").Trim(), CompareOptions.IgnoreCase) == 0;
}

public class SaveBreakTypesHandler(IShiftDbContext db) : IRequestHandler<SaveBreakTypesCommand>
{
    public async Task Handle(SaveBreakTypesCommand request, CancellationToken ct)
    {
        var active = await db.BreakTypes.Where(t => t.IsActive).ToListAsync(ct);
        foreach (var gone in active.Where(t => request.Items.All(i => i.Id != t.Id)))
        {
            gone.IsActive = false;
            gone.UpdatedAt = DateTime.UtcNow;
        }
        for (var order = 0; order < request.Items.Count; order++)
        {
            var item = request.Items[order];
            BreakType type;
            if (item.Id is { } id)
                type = active.FirstOrDefault(t => t.Id == id) ?? throw new InvalidOperationException(BreakPick.Gone);
            else db.BreakTypes.Add(type = new BreakType());
            type.Name = item.Name.Trim();
            type.Minutes = item.Minutes;
            type.Deduction = item.Deduction;
            type.SortOrder = order;
            type.UpdatedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync(ct);
    }
}

// Molaya tür seçmek ve türün o anki hâlini molaya kopyalamak.
internal static class BreakPick
{
    public const string Gone = "Bu mola türü artık yok. Yeniden seç.";

    public static async Task<BreakType> FindAsync(IShiftDbContext db, Guid? typeId, CancellationToken ct)
    {
        var active = await db.BreakTypes.Where(t => t.IsActive).ToListAsync(ct);
        if (typeId is { } id) return active.FirstOrDefault(t => t.Id == id) ?? throw new InvalidOperationException(Gone);
        return active.Count == 1 ? active[0] : throw new InvalidOperationException("Mola türünü seç.");
    }

    public static void Copy(ClockBreak rest, BreakType type)
    {
        rest.BreakTypeId = type.Id;
        rest.TypeName = type.Name;
        rest.PlannedMinutes = type.Minutes;
        rest.Deduction = type.Deduction;
    }

    // Yöneticinin yalnız bu mola için "düşülsün / düşülmesin" kararı. Boşsa olduğu gibi kalır.
    public static void Override(ClockBreak rest, bool? deduct)
    {
        if (deduct is { } d) rest.Deduction = d ? BreakDeduction.All : BreakDeduction.None;
    }
}
