using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftCover;

public record ShiftCoverQuery(Guid ShiftId) : IRequest<CoverDto>;
public record OpenCoversQuery(Guid BranchId) : IRequest<IReadOnlyList<OpenCoverDto>>;
public record MyCoverOffersQuery : IRequest<IReadOnlyList<MyCoverOfferDto>>;
public record AskCoverCommand(Guid ShiftId, IReadOnlyList<Guid> UserIds, string? Note) : IRequest<int>;
public record CancelCoverCommand(Guid ShiftId) : IRequest;

// ArriveInMinutes: vardiya başladıysa ya da başlamak üzereyse kişi ne kadar sonra gelebileceğini söyler;
// vardiyanın başlangıcı buna göre kayar, kişi geç kalmış sayılmaz.
public record RespondCoverCommand(Guid OfferId, bool Accept, int ArriveInMinutes = 0) : IRequest;

public class AskCoverValidator : AbstractValidator<AskCoverCommand>
{
    public AskCoverValidator()
    {
        RuleFor(x => x.UserIds).NotEmpty().WithMessage("En az bir kişi seç.")
            .Must(ids => ids is null || ids.Count <= 200).WithMessage("Bir seferde en çok 200 kişiye sorulabilir.");
        RuleFor(x => x.Note).MaximumLength(200).WithMessage("Not en çok 200 karakter olabilir.");
    }
}

public class RespondCoverValidator : AbstractValidator<RespondCoverCommand>
{
    public RespondCoverValidator()
        => RuleFor(x => x.ArriveInMinutes).InclusiveBetween(0, 240).WithMessage("Geliş süresi en çok 4 saat olabilir.");
}

public class ShiftCoverHandlers :
    IRequestHandler<ShiftCoverQuery, CoverDto>,
    IRequestHandler<OpenCoversQuery, IReadOnlyList<OpenCoverDto>>,
    IRequestHandler<MyCoverOffersQuery, IReadOnlyList<MyCoverOfferDto>>,
    IRequestHandler<AskCoverCommand, int>,
    IRequestHandler<CancelCoverCommand>,
    IRequestHandler<RespondCoverCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IShiftRuleChecker _rules;

    public ShiftCoverHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, IShiftRuleChecker rules)
    {
        _db = db;
        _currentUser = currentUser;
        _rules = rules;
    }

    private Guid Me => _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    private async Task<Shift.Domain.Entities.Shift> ShiftAsync(Guid id, CancellationToken ct)
        => await _db.Shifts.Include(s => s.Position).Include(s => s.User).Include(s => s.Branch).FirstOrDefaultAsync(s => s.Id == id, ct)
            ?? throw new InvalidOperationException("Vardiya bulunamadı.");

    private Task<CoverRequest?> LiveRequestAsync(Guid shiftId, CancellationToken ct)
        => CoverRules.Live(_db, BusinessTime.Now()).Include(r => r.Offers).FirstOrDefaultAsync(r => r.ShiftId == shiftId, ct);

    public async Task<CoverDto> Handle(ShiftCoverQuery r, CancellationToken ct)
    {
        var shift = await ShiftAsync(r.ShiftId, ct);
        var now = BusinessTime.Now();
        var checkedIn = await CoverRules.CheckedInAsync(_db, shift, ct);
        var open = await LiveRequestAsync(shift.Id, ct);
        var answers = open?.Offers.ToDictionary(o => o.UserId, o => o.Answer) ?? [];
        var candidates = await CoverRules.CandidatesAsync(_db, shift, Me, answers, ct);
        return new CoverDto(shift.Id, shift.StartTime, shift.EndTime, shift.Position.Name, shift.User?.FullName,
            CoverRules.AskBlocked(shift, checkedIn, now), !checkedIn && shift.EndTime > now,
            open is not null, open?.Note, candidates.Select(c => c.Dto).ToList());
    }

    public async Task<IReadOnlyList<OpenCoverDto>> Handle(OpenCoversQuery r, CancellationToken ct)
        => await CoverRules.Live(_db, BusinessTime.Now()).Where(c => c.Shift.BranchId == r.BranchId)
            .OrderBy(c => c.StartTime)
            .Select(c => new OpenCoverDto(c.ShiftId, c.StartTime, c.Offers.Count, c.Offers.Count(o => o.Answer == CoverAnswer.Waiting)))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<MyCoverOfferDto>> Handle(MyCoverOffersQuery r, CancellationToken ct)
    {
        var me = Me;
        return await CoverRules.Live(_db, BusinessTime.Now())
            .SelectMany(c => c.Offers.Where(o => o.UserId == me && o.Answer == CoverAnswer.Waiting), (c, o) => new { c, o.Id })
            .OrderBy(x => x.c.StartTime)
            .Select(x => new MyCoverOfferDto(x.Id, x.c.Shift.Branch.Name, x.c.Shift.Position.Name, x.c.Shift.Position.ColorCode,
                x.c.StartTime, x.c.EndTime, x.c.Note))
            .ToListAsync(ct);
    }

    public async Task<int> Handle(AskCoverCommand r, CancellationToken ct)
    {
        var me = Me;
        var shift = await ShiftAsync(r.ShiftId, ct);
        if (CoverRules.AskBlocked(shift, await CoverRules.CheckedInAsync(_db, shift, ct), BusinessTime.Now()) is { } blocked)
            throw new InvalidOperationException(blocked);

        var request = await LiveRequestAsync(shift.Id, ct);
        var asked = request?.Offers.Select(o => o.UserId).ToHashSet() ?? [];
        var candidates = (await CoverRules.CandidatesAsync(_db, shift, me, new Dictionary<Guid, CoverAnswer>(), ct))
            .ToDictionary(c => c.Dto.UserId);
        var picked = new List<CoverRules.Candidate>();
        foreach (var id in r.UserIds.Distinct().Where(id => !asked.Contains(id)))
        {
            if (!candidates.TryGetValue(id, out var c)) throw new InvalidOperationException("Seçtiğin kişilerden biri bu şubede çalışmıyor.");
            if (!c.Dto.CanAsk)
                throw new InvalidOperationException($"{c.Dto.FullName} kişisine sorulamaz{(c.Dto.Notes.Count > 0 ? $": {c.Dto.Notes[0].ToLower(new("tr-TR"))}" : "")}.");
            picked.Add(c);
        }
        if (picked.Count == 0) throw new InvalidOperationException("Seçtiğin kişilere zaten soruldu.");

        if (request is null)
        {
            await ShiftHandover.CancelCoverAsync(_db, shift.Id, ct);   // geçersiz kalmış eski talep
            request = new CoverRequest
            {
                ShiftId = shift.Id, FromUserId = shift.UserId, StartTime = shift.StartTime, EndTime = shift.EndTime, CreatedByUserId = me
            };
            _db.CoverRequests.Add(request);
        }
        request.Note = string.IsNullOrWhiteSpace(r.Note) ? request.Note : r.Note.Trim();

        foreach (var c in picked)
        {
            _db.CoverOffers.Add(new CoverOffer { RequestId = request.Id, UserId = c.Dto.UserId, KnownRules = c.KnownRules });
            Notifier.Add(_db, c.Dto.UserId, NotificationType.CoverRequested,
                $"{shift.Branch.Name}: {CoverRules.When(shift.StartTime, shift.EndTime)} {shift.Position.Name} vardiyasına gelebilir misin?", shift.Id, branchId: shift.BranchId);
        }
        await _db.SaveChangesAsync(ct);
        return picked.Count;
    }

    public async Task Handle(CancelCoverCommand r, CancellationToken ct)
    {
        await ShiftHandover.CancelCoverAsync(_db, r.ShiftId, ct);
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(RespondCoverCommand r, CancellationToken ct)
    {
        var me = Me;
        var offer = await _db.CoverOffers.FirstOrDefaultAsync(o => o.Id == r.OfferId, ct)
            ?? throw new InvalidOperationException("Bu vardiya artık açık değil.");
        if (offer.UserId != me) throw new ForbiddenAccessException("Bu soru sana sorulmadı.");
        if (offer.Answer != CoverAnswer.Waiting) throw new InvalidOperationException("Buna zaten yanıt verdin.");

        var now = BusinessTime.Now();
        var request = await CoverRules.Live(_db, now).Include(c => c.Offers).FirstOrDefaultAsync(c => c.Id == offer.RequestId, ct);
        if (request is null)
        {
            if (!r.Accept) return;   // vardiya bu arada doldu; "gelemem" diyene hata gösterme
            throw new InvalidOperationException("Bu vardiya artık açık değil. Bir arkadaşın almış ya da plan değişmiş olabilir.");
        }
        var shift = await ShiftAsync(request.ShiftId, ct);
        offer.UpdatedAt = DateTime.UtcNow;

        if (!r.Accept)
        {
            offer.Answer = CoverAnswer.Declined;
            if (request.Offers.All(o => o.Id == offer.Id || o.Answer == CoverAnswer.Declined))
                Notifier.Add(_db, request.CreatedByUserId, NotificationType.CoverAnswered, request.Offers.Count == 1
                    ? $"Sorduğun kişi {CoverRules.When(shift.StartTime, shift.EndTime)} vardiyasına gelemiyor."
                    : $"Sorduğun {request.Offers.Count} kişi de {CoverRules.When(shift.StartTime, shift.EndTime)} vardiyasına gelemiyor.", shift.Id, branchId: shift.BranchId);
            await _db.SaveChangesAsync(ct);
            return;
        }

        var start = Arrival(shift.StartTime, now, r.ArriveInMinutes);
        if (start >= shift.EndTime) throw new InvalidOperationException("Bu sürede vardiya bitmiş oluyor. Daha erken bir geliş seç.");

        // Sorulduğundan beri başka vardiya yazılmış olabilir: çakışma burada hata verir.
        await _rules.CheckAsync(me, start, shift.EndTime, excludeShiftId: shift.Id, ct);
        var issues = await LaborCompliance.ForAssignmentAsync(_db, me, [new PlannedShift(shift.Id, start, shift.EndTime)], null, ct);
        if ((CoverRules.Mask(issues) & ~offer.KnownRules) != 0)
            throw new InvalidOperationException("Planın değiştiği için bu vardiya artık kanun sınırını aşıyor. Yöneticinle konuş.");

        var from = shift.UserId;
        var original = CoverRules.When(shift.StartTime, shift.EndTime);
        var late = start != shift.StartTime ? $", başlangıç {start:HH:mm}" : "";
        var myName = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync(ct);
        await ShiftHandover.CloseOpenAsync(_db, shift, me, ct);
        offer.Answer = CoverAnswer.Accepted;
        request.Status = CoverStatus.Filled;
        shift.UserId = me;
        shift.StartTime = start;
        shift.UpdatedAt = DateTime.UtcNow;

        if (from is { } previous)
            Notifier.Add(_db, previous, NotificationType.ShiftCancelled, $"{original} vardiyanı {myName} aldı.", shift.Id, branchId: shift.BranchId);
        var told = await ManagerIdsAsync(shift.BranchId, ct);
        foreach (var id in told.Append(request.CreatedByUserId).Distinct().Where(id => id != me && id != from))
            Notifier.Add(_db, id, NotificationType.CoverAnswered, $"{myName} {original} vardiyasını aldı{late}.", shift.Id, branchId: shift.BranchId);
        await _db.SaveChangesAsync(ct);
    }

    // Başlangıca bir saatten fazla varsa plan değişmez. Aksi halde gelişe göre, 5 dakikaya yuvarlanır.
    private static DateTime Arrival(DateTime start, DateTime now, int minutes)
    {
        if (start - now > TimeSpan.FromHours(1)) return start;
        var at = now.AddMinutes(minutes);
        var step = TimeSpan.FromMinutes(5).Ticks;
        at = new DateTime((at.Ticks + step - 1) / step * step, start.Kind);
        return at > start ? at : start;
    }

    private async Task<List<Guid>> ManagerIdsAsync(Guid branchId, CancellationToken ct)
        => [.. await _db.UserRoles.Where(ur => ur.Role.Type == RoleType.Owner).Select(ur => ur.UserId).ToListAsync(ct),
            .. await Notifier.Holders(_db, [branchId], Permission.Schedule).ToListAsync(ct)];
}
