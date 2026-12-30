using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Announcements.Audience;

// Yalnız o gün çalışanlara duyuru.
public enum AnnouncementWorkday { Today = 0, Tomorrow = 1 }

// Yayınlamadan önce: kime gidecek (yazan hariç) ve hesabı olmadığı için kim göremeyecek.
public record AnnouncementAudienceQuery(Guid? BranchId, RoleType? TargetRole, AnnouncementWorkday? Workday) : IRequest<AnnouncementAudienceDto>;
public record AnnouncementAudienceDto(IReadOnlyList<string> Names, IReadOnlyList<string> Unreached);

public class AnnouncementAudienceHandler : IRequestHandler<AnnouncementAudienceQuery, AnnouncementAudienceDto>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public AnnouncementAudienceHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<AnnouncementAudienceDto> Handle(AnnouncementAudienceQuery r, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        var people = await AnnouncementAudience.ResolveAsync(_db, r.BranchId, r.TargetRole, AnnouncementAudience.DayOf(r.Workday), ct);
        var turkish = StringComparer.Create(new("tr-TR"), false);
        List<string> Names(bool active) => people.Where(p => p.IsActive == active && p.Id != me).Select(p => p.FullName).Order(turkish).ToList();
        return new AnnouncementAudienceDto(Names(true), Names(false));
    }
}

public static class AnnouncementAudience
{
    public record Person(Guid Id, string FullName, bool IsActive);

    public static DateOnly? DayOf(AnnouncementWorkday? workday)
        => workday is { } w ? DateOnly.FromDateTime(BusinessTime.Now()).AddDays((int)w) : null;

    // Şube ∩ (rol ya da o gün çalışanlar). Ayrılan çıkar; hesabını açmamış kişi IsActive=false döner.
    public static async Task<List<Person>> ResolveAsync(IShiftDbContext db, Guid? branchId, RoleType? role, DateOnly? day, CancellationToken ct)
    {
        var people = db.Users.Where(u => u.IsActive || (u.PasswordHash == "" && u.ErasedAt == null && u.DeactivatedAt == null));

        if (day is { } d)
        {
            var ids = await WorkingAsync(db, branchId!.Value, d, ct);
            people = people.Where(u => ids.Contains(u.Id));
        }
        else if (branchId is { } b)
            people = people.Where(u => db.UserBranches.Any(ub => ub.UserId == u.Id && ub.BranchId == b));

        if (role is { } r)
            people = people.Where(u => db.UserRoles.Any(ur => ur.UserId == u.Id && ur.Role.Type == r));

        return await people.Select(u => new Person(u.Id, u.FullName, u.IsActive)).ToListAsync(ct);
    }

    // O gün başlayan yayınlanmış vardiyası olup izinli olmayanlar; bugün için şu an işte olanlar da.
    private static async Task<List<Guid>> WorkingAsync(IShiftDbContext db, Guid branchId, DateOnly day, CancellationToken ct)
    {
        var start = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var end = start.AddDays(1);
        var planned = await db.Shifts
            .Where(s => s.BranchId == branchId && s.UserId != null && ShiftMatcher.Assigned.Contains(s.Status) && s.StartTime >= start && s.StartTime < end)
            .Select(s => s.UserId!.Value).Distinct().ToListAsync(ct);
        planned.RemoveAll((await LeaveQuiet.OffAsync(db, planned, day, ct)).Contains);
        if (day != DateOnly.FromDateTime(BusinessTime.Now())) return planned;
        var inside = await db.TimeClocks
            .Where(t => t.BranchId == branchId && t.CheckOutTime == null && t.RejectedAt == null)
            .Select(t => t.UserId).ToListAsync(ct);
        return planned.Union(inside).ToList();
    }
}
