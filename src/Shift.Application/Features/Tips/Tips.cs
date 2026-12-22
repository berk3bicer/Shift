using System.Globalization;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.TimeClocks.List;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tips;

public record TipBoardQuery(Guid BranchId) : IRequest<TipBoardDto>;
public record TipBoardDto(IReadOnlyList<TipPoolDto> Pools, IReadOnlyList<TipPositionDto> Positions);
public record TipPositionDto(Guid Id, string Name, decimal Points);
public record TipPoolDto(
    Guid Id, DateOnly From, DateOnly To, decimal Amount, DateTime CreatedAt, string CreatedBy, DateTime? PaidAt, IReadOnlyList<TipShareDto> Shares);
public record TipShareDto(Guid UserId, string Name, decimal Hours, decimal Points, decimal Amount, bool IsAdjusted);

// Dağıtımdan önce: puantajdan gelen saatler. OpenClocks = çıkışı eksik olduğu için saati sayılmayanlar.
public record TipPreviewQuery(Guid BranchId, DateOnly From, DateOnly To) : IRequest<TipPreviewDto>;
public record TipPreviewDto(IReadOnlyList<TipPersonDto> People, IReadOnlyList<string> OpenClocks, IReadOnlyList<TipPeriodDto> Overlaps);
public record TipPersonDto(Guid UserId, string Name, string? PositionName, decimal Hours, decimal Points);
public record TipPeriodDto(DateOnly From, DateOnly To, decimal Amount);

// People: ekranda görünen liste (elle değişmiş olabilir). Pay tutarını istemci değil sunucu hesaplar.
public record DistributeTipsCommand(Guid BranchId, DateOnly From, DateOnly To, decimal Amount, IReadOnlyList<TipInput> People) : IRequest<Guid>;
public record TipInput(Guid UserId, decimal Hours, decimal Points);
public record MarkTipsPaidCommand(Guid Id, bool Paid) : IRequest;
public record DeleteTipsCommand(Guid Id) : IRequest;
public record SetTipPointsCommand(Guid PositionId, decimal Points) : IRequest;

// Personel: kendi payı + nasıl hesaplandığı. Başkasının payı görünmez.
public record MyTipsQuery : IRequest<IReadOnlyList<MyTipDto>>;
public record MyTipDto(
    Guid Id, string BranchName, DateOnly From, DateOnly To, decimal PoolAmount, int PeopleCount, decimal TotalWeight,
    decimal Hours, decimal Points, decimal Amount, bool IsAdjusted, DateTime? PaidAt);

public static class TipRules
{
    public const int MaxDays = 62;
    public const decimal MaxPoints = 10m;

    // Saat × puan oranında, toplamı kuruşu kuruşuna tutan paylaşım (en büyük kalan yöntemi).
    // Tutar tam lira ise paylar da tam lira çıkar; bahşiş çoğunlukla elden dağıtılır.
    public static List<decimal> Split(decimal amount, IReadOnlyList<decimal> weights)
    {
        var total = weights.Sum();
        if (total <= 0) return weights.Select(_ => 0m).ToList();
        var unit = amount == decimal.Truncate(amount) ? 1m : 0.01m;
        var units = amount / unit;
        var raw = weights.Select(w => units * w / total).ToList();
        var shares = raw.Select(decimal.Floor).ToList();
        var left = (int)(units - shares.Sum());
        foreach (var i in raw.Select((r, i) => (Left: r - decimal.Floor(r), i)).OrderByDescending(x => x.Left).ThenBy(x => x.i).Take(left).Select(x => x.i))
            shares[i]++;
        return shares.Select(s => s * unit).ToList();
    }
}

public class TipPeriodValidator : AbstractValidator<TipPreviewQuery>
{
    public TipPeriodValidator()
        => RuleFor(x => x).Must(x => DistributeTipsValidator.ValidPeriod(x.From, x.To)).WithMessage(DistributeTipsValidator.PeriodMessage);
}

public class DistributeTipsValidator : AbstractValidator<DistributeTipsCommand>
{
    public const string PeriodMessage = "Tarihler bugünü geçmemeli ve en çok iki ay olmalı.";

    public static bool ValidPeriod(DateOnly from, DateOnly to)
        => from <= to && to <= DateOnly.FromDateTime(BusinessTime.Now()) && to.DayNumber - from.DayNumber < TipRules.MaxDays;

    public DistributeTipsValidator()
    {
        RuleFor(x => x).Must(x => ValidPeriod(x.From, x.To)).WithMessage(PeriodMessage);
        RuleFor(x => x.Amount).Must(a => a > 0 && a <= 10_000_000 && decimal.Round(a, 2) == a).WithMessage("Bahşiş tutarını sıfırdan büyük yaz.");
        RuleFor(x => x.People).NotEmpty().WithMessage("Bu tarihlerde paylaşacak kimse yok.");
        RuleFor(x => x.People).Must(p => p is null || p.Select(i => i.UserId).Distinct().Count() == p.Count).WithMessage("Aynı kişi iki kez yazılmış.");
        RuleForEach(x => x.People).Must(p => p.Hours is >= 0 and <= 1000 && decimal.Round(p.Hours, 2) == p.Hours
                && p.Points is >= 0 and <= TipRules.MaxPoints && decimal.Round(p.Points, 2) == p.Points)
            .WithMessage("Saat 0 ile 1000, puan 0 ile 10 arasında olmalı.");
    }
}

public class SetTipPointsValidator : AbstractValidator<SetTipPointsCommand>
{
    public SetTipPointsValidator()
        => RuleFor(x => x.Points).Must(p => p is >= 0 and <= TipRules.MaxPoints && decimal.Round(p, 2) == p).WithMessage("Puan 0 ile 10 arasında olmalı.");
}

public class TipHandlers :
    IRequestHandler<TipBoardQuery, TipBoardDto>, IRequestHandler<TipPreviewQuery, TipPreviewDto>, IRequestHandler<DistributeTipsCommand, Guid>,
    IRequestHandler<MarkTipsPaidCommand>, IRequestHandler<DeleteTipsCommand>, IRequestHandler<SetTipPointsCommand>,
    IRequestHandler<MyTipsQuery, IReadOnlyList<MyTipDto>>
{
    private static readonly CultureInfo Turkish = CultureInfo.GetCultureInfo("tr-TR");

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public TipHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<TipBoardDto> Handle(TipBoardQuery r, CancellationToken ct)
    {
        var pools = await _db.TipPools.Where(p => p.BranchId == r.BranchId).OrderByDescending(p => p.To).ThenByDescending(p => p.CreatedAt).Take(60)
            .Select(p => new TipPoolDto(p.Id, p.From, p.To, p.Amount, p.CreatedAt,
                _db.Users.Where(u => u.Id == p.CreatedByUserId).Select(u => u.FullName).FirstOrDefault() ?? "", p.PaidAt,
                p.Shares.OrderBy(s => s.User.FullName)
                    .Select(s => new TipShareDto(s.UserId, s.User.FullName, s.Hours, s.Points, s.Amount, s.IsAdjusted)).ToList()))
            .ToListAsync(ct);
        var positions = await _db.Positions.Where(p => p.IsActive).OrderBy(p => p.Name).Select(p => new TipPositionDto(p.Id, p.Name, p.TipPoints)).ToListAsync(ct);
        return new TipBoardDto(pools, positions);
    }

    // Şubede o tarihlerde çalışanlar ve hiç girişi olmayan şube ekibi (0 saat; girişini unutan elle yazılabilsin).
    // Sahip işçi değildir, tedarikçi ekipten değildir: ikisi de pay almaz.
    private async Task<(List<TipPersonDto> People, List<string> Open)> PeopleAsync(Guid branchId, DateOnly from, DateOnly to, CancellationToken ct)
    {
        // Ücrete esas saat (tolerans, yuvarlama, mola) puantaj ekranındakiyle aynı hesaptan gelir.
        var clocks = await new ListTimeClocksHandler(_db, _currentUser).Handle(
            new ListTimeClocksQuery(false, branchId, from.ToDateTime(default, DateTimeKind.Utc), to.ToDateTime(TimeOnly.MaxValue, DateTimeKind.Utc)), ct);
        var minutes = clocks.GroupBy(c => c.UserId).ToDictionary(g => g.Key, g => g.Sum(c => c.PaidMinutes ?? 0));
        var ids = minutes.Keys.ToList();
        var people = await _db.Users
            .Where(u => (ids.Contains(u.Id) || (u.IsActive && _db.UserBranches.Any(b => b.UserId == u.Id && b.BranchId == branchId)))
                     && !_db.UserRoles.Any(x => x.UserId == u.Id && (x.Role.Type == RoleType.Owner || x.Role.Type == RoleType.Supplier)))
            .OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Select(u => new { u.Id, u.FullName, Position = u.Position != null ? u.Position.Name : null, Points = u.Position != null ? u.Position.TipPoints : 1m })
            .ToListAsync(ct);
        var open = clocks.Where(c => c.CheckOutTime is null && people.Any(p => p.Id == c.UserId)).Select(c => c.UserFullName).Distinct().Order().ToList();
        return (people.Select(p => new TipPersonDto(p.Id, p.FullName, p.Position,
            Math.Round((decimal)minutes.GetValueOrDefault(p.Id) / 60m, 2, MidpointRounding.AwayFromZero), p.Points)).ToList(), open);
    }

    public async Task<TipPreviewDto> Handle(TipPreviewQuery r, CancellationToken ct)
    {
        var (people, open) = await PeopleAsync(r.BranchId, r.From, r.To, ct);
        var overlaps = await _db.TipPools.Where(p => p.BranchId == r.BranchId && p.From <= r.To && p.To >= r.From).OrderBy(p => p.From)
            .Select(p => new TipPeriodDto(p.From, p.To, p.Amount)).ToListAsync(ct);
        return new TipPreviewDto(people, open, overlaps);
    }

    public async Task<Guid> Handle(DistributeTipsCommand r, CancellationToken ct)
    {
        var me = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        if (await _db.TipPools.AnyAsync(p => p.BranchId == r.BranchId && p.From == r.From && p.To == r.To && p.Amount == r.Amount, ct))
            throw new InvalidOperationException("Bu tarihler için aynı tutar zaten dağıtıldı.");

        var (people, _) = await PeopleAsync(r.BranchId, r.From, r.To, ct);
        var input = r.People.ToDictionary(p => p.UserId);
        if (input.Keys.Except(people.Select(p => p.UserId)).Any() || people.Any(p => p.Hours > 0 && !input.ContainsKey(p.UserId)))
            throw new InvalidOperationException("Ekip ya da puantaj bu arada değişti. Dağıtımı yeniden aç.");

        var rows = people.Where(p => input.ContainsKey(p.UserId))
            .Select(p => (Base: p, Now: input[p.UserId], Adjusted: input[p.UserId].Hours != p.Hours || input[p.UserId].Points != p.Points)).ToList();
        if (rows.Any(x => x.Adjusted && x.Now.UserId == me))   // sahip listede zaten yok
            throw new ForbiddenAccessException("Kendi saatini ya da puanını değiştiremezsin; bunu işletme sahibi yapar.");
        // Hiç çalışmamış ve dokunulmamış kişi kayda girmez; sıfırlanan kişi girer ki neden pay almadığını görsün.
        rows = rows.Where(x => x.Adjusted || x.Now.Hours > 0).ToList();
        if (rows.Sum(x => x.Now.Hours * x.Now.Points) <= 0)
            throw new InvalidOperationException("Paylaşacak saat yok. Tarihleri ya da puanları kontrol et.");

        var pool = new TipPool { BranchId = r.BranchId, From = r.From, To = r.To, Amount = r.Amount, CreatedByUserId = me };
        var amounts = TipRules.Split(r.Amount, rows.Select(x => x.Now.Hours * x.Now.Points).ToList());
        for (var i = 0; i < rows.Count; i++)
            pool.Shares.Add(new TipShare { UserId = rows[i].Now.UserId, Hours = rows[i].Now.Hours, Points = rows[i].Now.Points, Amount = amounts[i], IsAdjusted = rows[i].Adjusted });
        _db.TipPools.Add(pool);
        // Tutar bildirimde yazmaz: telefonun kilit ekranında görünür.
        var period = r.From == r.To ? r.From.ToString("d MMMM", Turkish) : $"{r.From.ToString("d MMMM", Turkish)} – {r.To.ToString("d MMMM", Turkish)}";
        foreach (var s in pool.Shares.Where(s => s.Amount > 0 && s.UserId != me))
            Notifier.Add(_db, s.UserId, NotificationType.TipShared, $"{period} bahşişinden payın belli oldu.", pool.Id);
        await _db.SaveChangesAsync(ct);
        return pool.Id;
    }

    public async Task Handle(MarkTipsPaidCommand r, CancellationToken ct)
    {
        var pool = await _db.TipPools.FirstOrDefaultAsync(p => p.Id == r.Id, ct) ?? throw new InvalidOperationException("Dağıtım bulunamadı.");
        if ((pool.PaidAt != null) == r.Paid) return;
        (pool.PaidAt, pool.UpdatedAt) = (r.Paid ? DateTime.UtcNow : null, DateTime.UtcNow);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteTipsCommand r, CancellationToken ct)
    {
        if (await _db.TipPools.Include(p => p.Shares).FirstOrDefaultAsync(p => p.Id == r.Id, ct) is not { } pool) return;
        if (pool.PaidAt != null) throw new InvalidOperationException("Ödenmiş dağıtım silinemez.");
        // Bildirimi de kalkar: dokunan kişi artık olmayan bir pay aramasın.
        _db.Notifications.RemoveRange(await _db.Notifications.Where(n => n.Type == NotificationType.TipShared && n.RelatedEntityId == pool.Id).ToListAsync(ct));
        _db.TipPools.Remove(pool);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(SetTipPointsCommand r, CancellationToken ct)
    {
        var position = await _db.Positions.FirstOrDefaultAsync(p => p.Id == r.PositionId, ct) ?? throw new InvalidOperationException("Pozisyon bulunamadı.");
        (position.TipPoints, position.UpdatedAt) = (r.Points, DateTime.UtcNow);
        await _db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<MyTipDto>> Handle(MyTipsQuery r, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        return await _db.TipShares.Where(s => s.UserId == me).OrderByDescending(s => s.Pool.To).ThenByDescending(s => s.Pool.CreatedAt).Take(60)
            .Select(s => new MyTipDto(s.PoolId, s.Pool.Branch.Name, s.Pool.From, s.Pool.To, s.Pool.Amount,
                s.Pool.Shares.Count(x => x.Amount > 0), s.Pool.Shares.Sum(x => x.Hours * x.Points),
                s.Hours, s.Points, s.Amount, s.IsAdjusted, s.Pool.PaidAt)).ToListAsync(ct);
    }
}
