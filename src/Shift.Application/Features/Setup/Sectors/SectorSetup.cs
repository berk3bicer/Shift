using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Roles;
using Shift.Application.Features.Tasks.Favorites;
using Shift.Application.Features.Training;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Setup.Sectors;

// Type boşsa işletmenin kendi alanı.
public record SectorPackQuery(int? Type) : IRequest<SectorPackDto>;

// Positions: paketteki adlar ve sahibin elle yazdıkları. Diğerleri yalnız paketteki adlar.
public record ApplySectorPackCommand(int Type, IReadOnlyList<string> Positions, IReadOnlyList<string> Lists,
    IReadOnlyList<string> Tasks, IReadOnlyList<string> Cards) : IRequest<ApplySectorPackResult>;

// Gerçekten eklenen sayılar.
public record ApplySectorPackResult(int Positions, int Lists, int Tasks, int Cards);

public record SectorPackDto(int Type, string Name, string? Note, string Opens, string Closes,
    IReadOnlyList<SectorPositionDto> Positions, IReadOnlyList<SectorListDto> Lists,
    IReadOnlyList<SectorTaskDto> Tasks, IReadOnlyList<SectorCardDto> Cards);
public record SectorPositionDto(string Name, string ColorCode, bool Exists);
public record SectorListDto(string Name, int Type, string? Position, int Days, bool InLogbook, IReadOnlyList<SectorItemDto> Items, bool Exists);
public record SectorItemDto(string Text, int Kind, string? Unit, decimal? Min, decimal? Max);
public record SectorTaskDto(string Title, int Category, string? Position, bool Exists);
public record SectorCardDto(string Title, int? Day, IReadOnlyList<string> Steps, bool NeededOnShift, string? Position, bool Exists);

public class SectorPackValidator : AbstractValidator<SectorPackQuery>
{
    public SectorPackValidator() =>
        RuleFor(x => x.Type).Must(t => t is null || Enum.IsDefined((BusinessType)t.Value)).WithMessage("İşletme alanı geçersiz.");
}

public class ApplySectorPackValidator : AbstractValidator<ApplySectorPackCommand>
{
    public const int MaxPositions = 30;

    public ApplySectorPackValidator()
    {
        RuleFor(x => x.Type).Must(t => Enum.IsDefined((BusinessType)t)).WithMessage("İşletme alanı geçersiz.");
        RuleFor(x => x.Positions).NotNull()
            .Must(p => p is null || p.Count <= MaxPositions).WithMessage($"En çok {MaxPositions} pozisyon eklenebilir.");
        RuleForEach(x => x.Positions)
            .Must(p => !string.IsNullOrWhiteSpace(p)).WithMessage("Pozisyon adı boş olamaz.")
            .Must(p => p is null || p.Trim().Length <= 100).WithMessage("Pozisyon adı en çok 100 karakter olabilir.");
        RuleFor(x => x.Lists).NotNull();
        RuleFor(x => x.Tasks).NotNull();
        RuleFor(x => x.Cards).NotNull();
    }
}

public class SectorSetupHandlers : IRequestHandler<SectorPackQuery, SectorPackDto>,
    IRequestHandler<ApplySectorPackCommand, ApplySectorPackResult>
{
    // web/lib/position-color.ts paleti: ilk beşi paketin sırası, kalanı ek pozisyonlar.
    private static readonly string[] Palette =
        ["#0f4c81", "#b55a30", "#378661", "#5f4b8b", "#d69c2f", "#ce5b78", "#00656e", "#755139"];

    private readonly IShiftDbContext _db;
    private readonly ITenantProvider _tenant;

    public SectorSetupHandlers(IShiftDbContext db, ITenantProvider tenant)
    {
        _db = db;
        _tenant = tenant;
    }

    public async Task<SectorPackDto> Handle(SectorPackQuery q, CancellationToken ct)
    {
        var pack = SectorCatalog.For(q.Type is { } t ? (BusinessType)t : (await TenantAsync(ct)).Type);
        var positions = await _db.Positions.AsNoTracking().Where(p => p.IsActive).ToListAsync(ct);
        var lists = await _db.Checklists.Where(c => c.IsActive).Select(c => c.Name).ToListAsync(ct);
        var tasks = await _db.FavoriteTasks.Select(f => f.Title).ToListAsync(ct);
        var cards = await _db.TrainingCards.Where(c => c.IsActive).Select(c => c.Title).ToListAsync(ct);
        var color = Colors(positions);
        return new SectorPackDto((int)pack.Type, pack.Name, pack.Note, pack.Opens, pack.Closes,
            pack.Positions.Select(name => positions.FirstOrDefault(p => Same(p.Name, name)) is { } p
                ? new SectorPositionDto(name, p.ColorCode ?? color(), true)
                : new SectorPositionDto(name, color(), false)).ToList(),
            pack.Lists.Select(l => new SectorListDto(l.Name, (int)l.Type, l.Position, l.Days, l.InLogbook,
                l.Items.Select(i => new SectorItemDto(i.Text, (int)Kind(i), i.Unit, null, null)).ToList(), Has(lists, l.Name))).ToList(),
            pack.Tasks.Select(x => new SectorTaskDto(x.Title, (int)x.Category, x.Position, Has(tasks, x.Title))).ToList(),
            pack.Cards.Select(c => new SectorCardDto(c.Title, c.Day, c.Steps, c.NeededOnShift, c.Position, Has(cards, c.Title))).ToList());
    }

    // Tek SaveChanges: hepsi ya da hiçbiri. Aynı adlı aktif kayda dokunulmaz, o yüzden tekrar basmak güvenli.
    public async Task<ApplySectorPackResult> Handle(ApplySectorPackCommand r, CancellationToken ct)
    {
        var tenant = await TenantAsync(ct);
        var pack = SectorCatalog.For((BusinessType)r.Type);
        var wantedLists = Pick(pack.Lists, l => l.Name, r.Lists, "liste");
        var wantedTasks = Pick(pack.Tasks, t => t.Title, r.Tasks, "görev");
        var wantedCards = Pick(pack.Cards, c => c.Title, r.Cards, "eğitim kartı");

        // Pozisyonlar önce: liste, görev ve kart onlara bağlanır.
        var positions = await _db.Positions.ToListAsync(ct);
        var color = Colors(positions.Where(p => p.IsActive));
        // Renkler ekrandaki gibi bütün paket için dağıtılır: bir pozisyon çıkarılınca ötekilerin rengi kaymasın.
        var shown = pack.Positions.Where(n => !positions.Any(p => p.IsActive && Same(p.Name, n))).ToDictionary(n => n, _ => color());
        var opened = 0;
        foreach (var raw in r.Positions)
        {
            var name = pack.Positions.FirstOrDefault(p => Same(p, raw)) ?? raw.Trim();
            if (positions.Any(p => p.IsActive && Same(p.Name, name))) continue;
            if (positions.FirstOrDefault(p => Same(p.Name, name)) is { } closed)
            {
                closed.IsActive = true;
                closed.UpdatedAt = DateTime.UtcNow;
            }
            else
            {
                var position = new Position { Name = name, ColorCode = shown.GetValueOrDefault(name) ?? color() };
                _db.Positions.Add(position);
                positions.Add(position);
            }
            opened++;
        }
        Guid? PositionId(string? name) => name is null ? null : positions.FirstOrDefault(p => p.IsActive && Same(p.Name, name))?.Id;

        var lists = await _db.Checklists.Where(c => c.IsActive).Select(c => c.Name).ToListAsync(ct);
        var newLists = wantedLists.Where(l => !Has(lists, l.Name)).Select(l => new Checklist
        {
            Name = l.Name, Type = l.Type, PositionId = PositionId(l.Position), Days = l.Days, InLogbook = l.InLogbook,
            NotifyMissed = false,
            Items = l.Items.Select((i, n) => new ChecklistItem { Text = i.Text, Kind = Kind(i), Unit = i.Unit, SortOrder = n }).ToList()
        }).ToList();
        _db.Checklists.AddRange(newLists);

        var favorites = await _db.FavoriteTasks.Select(f => new { f.Title, f.SortOrder }).ToListAsync(ct);
        var titles = favorites.Select(f => f.Title).ToList();
        var order = favorites.Count == 0 ? 0 : favorites.Max(f => f.SortOrder) + 1;
        var newTasks = wantedTasks.Where(t => !Has(titles, t.Title)).Select((t, n) => new FavoriteTask
        {
            Title = t.Title, Category = t.Category, AssignedPositionId = PositionId(t.Position), SortOrder = order + n
        }).ToList();
        if (newTasks.Count > 0 && favorites.Count + newTasks.Count > FavoriteTaskHandlers.Max)
            throw new InvalidOperationException(
                $"En fazla {FavoriteTaskHandlers.Max} favori görev olabilir. Daha az görev seç ya da favorilerden bazılarını sil.");
        _db.FavoriteTasks.AddRange(newTasks);

        var cards = await _db.TrainingCards.Where(c => c.IsActive).Select(c => c.Title).ToListAsync(ct);
        var newCards = wantedCards.Where(c => !Has(cards, c.Title)).Select(c => new TrainingCard
        {
            Title = c.Title, Day = c.Day, NeededOnShift = c.NeededOnShift, PositionId = PositionId(c.Position),
            Steps = string.Join('\n', TrainingRules.Clean(c.Steps))
        }).ToList();
        _db.TrainingCards.AddRange(newCards);

        tenant.Type = (BusinessType)r.Type;
        await _db.SaveChangesAsync(ct);
        return new ApplySectorPackResult(opened, newLists.Count, newTasks.Count, newCards.Count);
    }

    // Tenants'ta global filtre yok, Id açıkça verilir.
    private async Task<Tenant> TenantAsync(CancellationToken ct)
    {
        var id = _tenant.GetTenantId();
        return await _db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw new KeyNotFoundException("İşletme bulunamadı.");
    }

    // Paketin sırasıyla döner; pakette olmayan ad bütün isteği düşürür.
    private static List<T> Pick<T>(IReadOnlyList<T> all, Func<T, string> name, IReadOnlyList<string> wanted, string what)
    {
        if (wanted.Any(w => w is null || !all.Any(x => Same(name(x), w))))
            throw new InvalidOperationException($"Seçtiğin hazır {what} bulunamadı. Sayfayı yenile.");
        return all.Where(x => Has(wanted, name(x))).ToList();
    }

    private static bool Same(string a, string b) => RoleHandlers.Same(a.Trim(), b.Trim());
    private static bool Has(IEnumerable<string> names, string name) => names.Any(n => Same(n, name));
    private static ChecklistItemKind Kind(PackItem i) => i.Unit is null ? ChecklistItemKind.Check : ChecklistItemKind.Number;

    // Her çağrıda en az kullanılmış (eşitse palette önde olan) rengi verir.
    private static Func<string> Colors(IEnumerable<Position> positions)
    {
        var used = Palette.ToDictionary(c => c, c => positions.Count(p => string.Equals(p.ColorCode, c, StringComparison.OrdinalIgnoreCase)));
        return () =>
        {
            var next = Palette.MinBy(c => used[c])!;
            used[next]++;
            return next;
        };
    }
}
