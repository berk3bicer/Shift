using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Staff.Lists;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Create;

// DAVET modeli: yönetici şifre belirlemez. User IsActive=false + boş PasswordHash açılır,
// kriptografik davet token'ı üretilir (DB'ye HASH'i yazılır — RefreshToken deseni),
// personele linkli e-posta gider. Şifre accept-invite'ta personel tarafından konur.
// User + rol + şube + token tek SaveChanges'te → atomik (SaveChanges InvitationService'te).
public class CreateStaffHandler : IRequestHandler<CreateStaffCommand, CreateStaffResult>
{
    private readonly IShiftDbContext _db;
    private readonly IInvitationService _invites;

    public CreateStaffHandler(IShiftDbContext db, IInvitationService invites)
    {
        _db = db;
        _invites = invites;
    }

    public async Task<CreateStaffResult> Handle(CreateStaffCommand request, CancellationToken ct)
    {
        // E-posta GLOBAL benzersiz olmalı: login e-postayı tenant'tan bağımsız (global)
        // arar → tekil olmalı. Bu yüzden IgnoreQueryFilters (Register'daki gibi).
        var email = string.IsNullOrWhiteSpace(request.Email) ? null : EmailText.Clean(request.Email);
        if (email is not null && await _db.Users
                .IgnoreQueryFilters()
                .AnyAsync(u => u.Email != null && u.Email.ToLower() == email, ct))
            throw new InvalidOperationException("Bu e-posta zaten kayıtlı.");

        // Şubeler bu tenant'a ait mi? (global filter altında)
        var branchIds = await StaffBranches.ResolveAsync(_db, request.BranchIds ?? [], request.AllBranches, ct);

        if (request.PositionId is { } positionId)
        {
            var positionExists = await _db.Positions.AnyAsync(p => p.Id == positionId, ct);
            if (!positionExists)
                throw new InvalidOperationException("Pozisyon bulunamadı.");
        }

        // Roller global (tenant'sız) ve sabit seed'li → Type ile bul.
        var role = await _db.Roles.FirstOrDefaultAsync(r => r.Type == request.Role, ct);
        if (role is null)
            throw new InvalidOperationException("Rol bulunamadı.");
        var customRoleId = await CustomRoles.ResolveAsync(_db, request.Role, request.CustomRoleId, ct);

        var user = new User
        {
            // TenantId YOK — interceptor damgalar (tüm ITenantEntity'ler için).
            FullName = request.FullName,
            Email = email,
            PasswordHash = string.Empty, // şifre yok — davet kabulünde personel koyar
            PositionId = request.PositionId,
            AllBranches = request.AllBranches,
            PayHidden = request.PayHidden && request.Role == RoleType.Manager,
            CustomRoleId = customRoleId,
            IsActive = false,            // davet bekliyor; login IsActive kontrolüyle kapalı
        };
        _db.Users.Add(user);

        _db.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
        foreach (var id in branchIds)
            _db.UserBranches.Add(new UserBranch { UserId = user.Id, BranchId = id });

        // İşe giriş listesi kendiliğinden açılır.
        var (items, _) = await StaffListRules.TemplateAsync(_db, StaffListKind.Entry, ct);
        StaffListRules.Add(_db, user.Id, StaffListKind.Entry, null, items);

        // Token üret + kaydet (bekleyen User/rol/şube ekleriyle tek SaveChanges) + e-posta.
        // E-postasız kişiye davet yok, yalnız kayıt.
        if (email is null) await _db.SaveChangesAsync(ct);
        else await _invites.SendInviteAsync(user, ct);

        return new CreateStaffResult(user.Id);
    }
}
