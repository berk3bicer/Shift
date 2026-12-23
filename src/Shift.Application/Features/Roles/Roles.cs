using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Roles;

// İşletmenin kendi rolleri (ör. "Şef barista"). Yalnız işletme sahibi (AccessPolicy).
public record RoleDto(Guid Id, string Name, Permission Permissions, bool UnderManager);

public record ListRolesQuery : IRequest<IReadOnlyList<RoleDto>>;

// Id boşsa yeni rol. İzin değişikliği o roldeki herkeste hemen geçerli olur.
public record SaveRoleCommand(Guid? Id, string Name, Permission Permissions, bool UnderManager = true) : IRequest<Guid>;

public record DeleteRoleCommand(Guid Id) : IRequest;

public class SaveRoleValidator : AbstractValidator<SaveRoleCommand>
{
    public SaveRoleValidator()
    {
        RuleFor(x => x.Name).Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Rolün adını yaz.")
            .Must(n => n is null || n.Trim().Length <= 40).WithMessage("Rol adı en fazla 40 karakter olabilir.")
            .Must(n => n is null || !RoleHandlers.BuiltIn.Any(b => RoleHandlers.Same(b, n.Trim())))
            .WithMessage("Bu ad hazır rollerden birinin adı. Başka bir ad seç.");
        RuleFor(x => x.Permissions).Must(p => (p & Permissions.All) != Permission.None && (p & ~Permissions.All) == Permission.None)
            .WithMessage("En az bir iş seç. Hiçbirini açmayacaksan Personel rolü yeter.");
    }
}

public class RoleHandlers : IRequestHandler<ListRolesQuery, IReadOnlyList<RoleDto>>, IRequestHandler<SaveRoleCommand, Guid>, IRequestHandler<DeleteRoleCommand>
{
    public const int Max = 20;
    public static readonly string[] BuiltIn = ["İşletme sahibi", "Sahip", "Yönetici", "Kıdemli", "Eğitmen", "Personel", "Tedarikçi"];

    private static readonly System.Globalization.CompareInfo Turkish = System.Globalization.CultureInfo.GetCultureInfo("tr-TR").CompareInfo;
    public static bool Same(string a, string b) => Turkish.Compare(a, b, System.Globalization.CompareOptions.IgnoreCase) == 0;

    private readonly IShiftDbContext _db;

    public RoleHandlers(IShiftDbContext db) => _db = db;

    public async Task<IReadOnlyList<RoleDto>> Handle(ListRolesQuery request, CancellationToken ct)
        => await _db.CustomRoles.OrderBy(r => r.Name)
            .Select(r => new RoleDto(r.Id, r.Name, r.Permissions, r.UnderManager)).ToListAsync(ct);

    public async Task<Guid> Handle(SaveRoleCommand request, CancellationToken ct)
    {
        var name = request.Name.Trim();
        var roles = await _db.CustomRoles.ToListAsync(ct);
        if (roles.Any(r => r.Id != request.Id && Same(r.Name, name)))
            throw new InvalidOperationException("Bu adda bir rol zaten var.");

        CustomRole? role;
        if (request.Id is { } id)
        {
            role = roles.FirstOrDefault(r => r.Id == id) ?? throw new KeyNotFoundException("Rol bulunamadı.");
            role.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            if (roles.Count >= Max) throw new InvalidOperationException($"En fazla {Max} rol oluşturabilirsin.");
            _db.CustomRoles.Add(role = new CustomRole());
        }
        role.Name = name;
        role.Permissions = request.Permissions.Complete();
        role.UnderManager = request.UnderManager;
        await _db.SaveChangesAsync(ct);
        return role.Id;
    }

    public async Task Handle(DeleteRoleCommand request, CancellationToken ct)
    {
        var role = await _db.CustomRoles.FirstOrDefaultAsync(r => r.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Rol bulunamadı.");
        var people = await _db.Users.Where(u => u.CustomRoleId == role.Id).ToListAsync(ct);
        // Ayrılan ve bilgisi silinen kişi rolü tutmaz; Personel olur. Davet bekleyen tutar.
        var left = people.Where(u => !u.IsActive && (u.PasswordHash != string.Empty || u.ErasedAt != null)).ToList();
        if (people.Count > left.Count)
            throw new InvalidOperationException($"Bu rolde {people.Count - left.Count} kişi var. Önce Ekip sayfasından rollerini değiştir.");

        if (left.Count > 0)
        {
            var staff = await _db.Roles.FirstAsync(r => r.Type == RoleType.Staff, ct);
            var ids = left.Select(u => u.Id).ToList();
            _db.UserRoles.RemoveRange(await _db.UserRoles.Where(ur => ids.Contains(ur.UserId)).ToListAsync(ct));
            foreach (var u in left)
            {
                u.CustomRoleId = null;
                _db.UserRoles.Add(new UserRole { UserId = u.Id, RoleId = staff.Id });
            }
        }
        _db.CustomRoles.Remove(role);
        await _db.SaveChangesAsync(ct);
    }
}
