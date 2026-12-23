using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.UpdateAccess;

// Kişinin rolünü ve çalıştığı/yönettiği şubeleri değiştirir. Yalnız işletme sahibi (AccessPolicy).
public record UpdateStaffAccessCommand(Guid UserId, RoleType Role, IReadOnlyList<Guid> BranchIds, bool AllBranches = false,
    bool PayHidden = false, Guid? CustomRoleId = null) : IRequest;

public class UpdateStaffAccessValidator : AbstractValidator<UpdateStaffAccessCommand>
{
    public UpdateStaffAccessValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.Role)
            .Must(r => r is RoleType.Manager or RoleType.AssistantManager or RoleType.Trainer or RoleType.Custom or RoleType.Staff)
            .WithMessage("Bu rol verilemez.");
        RuleFor(x => x.CustomRoleId).NotEmpty().When(x => x.Role == RoleType.Custom).WithMessage("Rolü seç.");
        RuleFor(x => x.BranchIds).NotEmpty().When(x => !x.AllBranches).WithMessage("En az bir şube seçmelisin.");
    }
}

public class UpdateStaffAccessHandler : IRequestHandler<UpdateStaffAccessCommand>
{
    private readonly IShiftDbContext _db;

    public UpdateStaffAccessHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(UpdateStaffAccessCommand request, CancellationToken ct)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId, ct)
            ?? throw new KeyNotFoundException("Personel bulunamadı.");

        var userRoles = await _db.UserRoles.Include(ur => ur.Role).Where(ur => ur.UserId == user.Id).ToListAsync(ct);
        if (userRoles.Any(ur => ur.Role.Type == RoleType.Owner))
            throw new InvalidOperationException("İşletme sahibinin rolü değiştirilemez.");

        var wanted = await StaffBranches.ResolveAsync(_db, request.BranchIds, request.AllBranches, ct);
        var role = await _db.Roles.FirstOrDefaultAsync(r => r.Type == request.Role, ct)
            ?? throw new InvalidOperationException("Rol bulunamadı.");
        var customRoleId = await CustomRoles.ResolveAsync(_db, request.Role, request.CustomRoleId, ct);

        _db.UserRoles.RemoveRange(userRoles.Where(ur => ur.RoleId != role.Id));
        if (userRoles.All(ur => ur.RoleId != role.Id))
            _db.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });

        var branches = await _db.UserBranches.Where(ub => ub.UserId == user.Id).ToListAsync(ct);
        _db.UserBranches.RemoveRange(branches.Where(ub => !wanted.Contains(ub.BranchId)));
        foreach (var id in wanted.Where(id => branches.All(ub => ub.BranchId != id)))
            _db.UserBranches.Add(new UserBranch { UserId = user.Id, BranchId = id });

        user.AllBranches = request.AllBranches;
        user.PayHidden = request.PayHidden && request.Role == RoleType.Manager; // diğer roller ücreti zaten görmez
        user.CustomRoleId = customRoleId;
        user.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }
}
