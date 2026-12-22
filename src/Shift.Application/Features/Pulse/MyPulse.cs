using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Pulse;

// Son vardiyanın sorusu (ve verildiyse cevabı). Sorulacak vardiya yoksa boş döner.
public record MyPulseQuery() : IRequest<MyPulseDto?>;

// Managers / Owners: cevabı görecek kişilerin adları. Ekranda aynen yazılır.
public record MyPulseDto(Guid TimeClockId, DateOnly WorkDate, string BranchName,
    IReadOnlyList<string> Managers, IReadOnlyList<string> Owners, int? Score, string? Comment, bool OwnerOnly);

public record SavePulseCommand(Guid TimeClockId, int Score, string? Comment = null, bool OwnerOnly = false) : IRequest;
public record DeletePulseCommand(Guid TimeClockId) : IRequest;

public class SavePulseValidator : AbstractValidator<SavePulseCommand>
{
    public SavePulseValidator()
    {
        RuleFor(x => x.Score).InclusiveBetween(1, 5).WithMessage("Beş yüzden birini seç.");
        RuleFor(x => x.Comment).MaximumLength(500).WithMessage("Yorum en fazla 500 karakter olabilir.");
    }
}

public class MyPulseHandlers : IRequestHandler<MyPulseQuery, MyPulseDto?>, IRequestHandler<SavePulseCommand>, IRequestHandler<DeletePulseCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public MyPulseHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<MyPulseDto?> Handle(MyPulseQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        if (me.IsOwner || !await PulseRules.EnabledAsync(_db, ct)) return null;
        if (await PulseRules.LastShiftAsync(_db, me.UserId, ct) is not { } last) return null;

        var owners = await NamesAsync(_db.Users.Where(u => u.IsActive
            && _db.UserRoles.Any(r => r.UserId == u.Id && r.Role.Type == RoleType.Owner)), ct);
        var managers = me.AtLeast(RoleType.Manager) ? [] : await NamesAsync(_db.Users.Where(u => u.IsActive
            && _db.UserBranches.Any(b => b.UserId == u.Id && b.BranchId == last.BranchId)
            && _db.UserRoles.Any(r => r.UserId == u.Id && r.Role.Type == RoleType.Manager)
            && !_db.UserRoles.Any(r => r.UserId == u.Id && r.Role.Type == RoleType.Owner)), ct);
        var given = await _db.ShiftPulses.Where(p => p.TimeClockId == last.ClockId)
            .Select(p => new { p.Score, p.Comment, p.OwnerOnly }).FirstOrDefaultAsync(ct);
        return new MyPulseDto(last.ClockId, last.Day, last.BranchName, managers, owners,
            given?.Score, given?.Comment, given?.OwnerOnly ?? false);
    }

    public async Task Handle(SavePulseCommand request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var last = await PulseRules.LastShiftAsync(_db, me.UserId, ct);
        if (me.IsOwner || last?.ClockId != request.TimeClockId || !await PulseRules.EnabledAsync(_db, ct))
            throw new InvalidOperationException("Bu vardiya için artık cevap alınmıyor.");

        var pulse = await _db.ShiftPulses.FirstOrDefaultAsync(p => p.TimeClockId == last.ClockId, ct);
        if (pulse is null)
            _db.ShiftPulses.Add(pulse = new ShiftPulse { TimeClockId = last.ClockId, UserId = me.UserId });
        else pulse.UpdatedAt = DateTime.UtcNow;
        pulse.BranchId = last.BranchId;
        pulse.WorkDate = last.Day;
        pulse.Score = request.Score;
        pulse.Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim();
        // Yöneticinin cevabını eşit seviyedeki yönetici görmez; rolü sonradan değişse de öyle kalsın.
        pulse.OwnerOnly = request.OwnerOnly || me.AtLeast(RoleType.Manager);
        await _db.SaveChangesAsync(ct);
    }

    // Kişi kendi cevabını süre sınırı olmadan geri alabilir.
    public async Task Handle(DeletePulseCommand request, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        var pulse = await _db.ShiftPulses.FirstOrDefaultAsync(p => p.TimeClockId == request.TimeClockId && p.UserId == me, ct);
        if (pulse is null) return;
        _db.ShiftPulses.Remove(pulse);
        await _db.SaveChangesAsync(ct);
    }

    private static Task<List<string>> NamesAsync(IQueryable<User> users, CancellationToken ct)
        => users.OrderBy(u => u.FullName).Select(u => u.FullName).ToListAsync(ct);
}
