using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Shifts.List;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.Team;

// Personelin gördüğü ekip çizelgesi: kendi şubesinin YAYINLANMIŞ haftası, salt okunur.
// Buzdolabına asılan çizelgede ne varsa o döner: ad, görev, gün, saat ve açık vardiyalar.
// Taslak, ücret, e-posta, izin ve müsaitlik dönmez; not yalnız vardiyanın sahibine döner.
// Kapsam (yalnız kendi şubesi) AccessPolicy'de.
public record TeamScheduleQuery(Guid BranchId, DateTime RangeStart, DateTime RangeEnd) : IRequest<TeamScheduleDto>;

public record TeamScheduleDto(
    IReadOnlyList<ShiftDto> Shifts,
    IReadOnlyList<TeamMemberDto> People,
    IReadOnlyList<TeamPositionDto> Positions);

/// <param name="Resident">Bu şubenin ekibi: vardiyası olmasa da satırı çıkar. Diğerleri yalnız vardiyası olduğu için listededir.</param>
public record TeamMemberDto(Guid Id, string FullName, Guid? PositionId, bool Resident);

public record TeamPositionDto(Guid Id, string Name, string? ColorCode);

public class TeamScheduleValidator : AbstractValidator<TeamScheduleQuery>
{
    public TeamScheduleValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty().WithMessage("Şube seçilmeli.");
        RuleFor(x => x.RangeEnd).GreaterThan(x => x.RangeStart).WithMessage("Bitiş, başlangıçtan sonra olmalı.")
            .Must((q, end) => end - q.RangeStart <= TimeSpan.FromDays(31)).WithMessage("Bir seferde en fazla bir ay görülebilir.");
    }
}

public class TeamScheduleHandler : IRequestHandler<TeamScheduleQuery, TeamScheduleDto>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public TeamScheduleHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<TeamScheduleDto> Handle(TeamScheduleQuery request, CancellationToken ct)
    {
        var me = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        var published = await _db.Shifts
            .Where(s => s.BranchId == request.BranchId
                     && ShiftMatcher.Assigned.Contains(s.Status)
                     && s.StartTime < request.RangeEnd
                     && s.EndTime > request.RangeStart)
            .OrderBy(s => s.StartTime)
            .Select(s => new ShiftDto(
                s.Id, s.BranchId, s.UserId, s.User != null ? s.User.FullName : null,
                s.PositionId, s.Position.Name, s.Position.ColorCode,
                s.StartTime, s.EndTime,
                // Başkasının vardiyasını havuza koyduğu ya da havuzdan aldığı burada söylenmez.
                (int)(s.UserId == me ? s.Status : ShiftStatus.Published),
                s.UserId == me ? s.Notes : null))
            .ToListAsync(ct);

        // Çizelgedeki satırlar yöneticinin tablosuyla aynı: görevi olan ekip ve görevi seçilmemiş personel.
        // Bütün şubelere bakanlar ve eğitmenler yalnız vardiyaları olan şubede görünür.
        var assigned = published.Where(s => s.UserId != null).Select(s => s.UserId!.Value).Distinct().ToList();
        var people = await _db.Users
            .Select(u => new
            {
                u.Id, u.FullName, u.PositionId,
                Resident = u.IsActive && !u.AllBranches
                    && _db.UserBranches.Any(ub => ub.UserId == u.Id && ub.BranchId == request.BranchId)
                    && !_db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Type == RoleType.Trainer)
                    && (u.PositionId != null || _db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Type == RoleType.Staff))
            })
            .Where(u => u.Resident || assigned.Contains(u.Id))
            .OrderBy(u => u.FullName)
            .Select(u => new TeamMemberDto(u.Id, u.FullName, u.PositionId, u.Resident))
            .ToListAsync(ct);

        var positionIds = people.Where(p => p.PositionId != null).Select(p => p.PositionId!.Value)
            .Concat(published.Select(s => s.PositionId)).Distinct().ToList();
        var positions = await _db.Positions
            .Where(p => positionIds.Contains(p.Id))
            .OrderBy(p => p.Name)
            .Select(p => new TeamPositionDto(p.Id, p.Name, p.ColorCode))
            .ToListAsync(ct);

        return new TeamScheduleDto(published, people, positions);
    }
}
