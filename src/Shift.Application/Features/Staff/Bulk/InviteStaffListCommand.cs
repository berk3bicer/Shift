using System.Globalization;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Staff.Lists;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Bulk;

// Bir listeyi tek seferde PERSONEL rolüyle davet eder (yönetici tek tek davet edilir).
// Hatalı satır diğerlerini durdurmaz: her satırın sonucu ayrı döner, ekranda düzeltilip yeniden gönderilir.
public record InviteStaffListCommand(Guid BranchId, IReadOnlyList<StaffRow> Rows) : IRequest<IReadOnlyList<StaffRowResult>>;

// Position: pozisyonun adı; yoksa yeni pozisyon olarak açılır. Boş = pozisyonsuz.
public record StaffRow(string? FullName, string? Email, string? Position);

// Sonuçlar satırlarla aynı sıradadır.
public record StaffRowResult(StaffRowOutcome Outcome, string? Message);

public enum StaffRowOutcome
{
    Invited = 0,
    MailFailed = 1,   // kişi eklendi ama e-posta gitmedi: Ekip sayfasından yeniden gönderilir
    Rejected = 2,     // eklenmedi, nedeni Message'da
    Added = 3         // e-postasız: eklendi, davet gitmedi
}

public class InviteStaffListValidator : AbstractValidator<InviteStaffListCommand>
{
    public const int MaxRows = 50;

    public InviteStaffListValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.Rows).NotEmpty().WithMessage("Listede kimse yok.")
            .Must(r => r is null || r.Count <= MaxRows).WithMessage($"Bir seferde en çok {MaxRows} kişi eklenebilir.");
    }
}

public class InviteStaffListHandler : IRequestHandler<InviteStaffListCommand, IReadOnlyList<StaffRowResult>>
{
    // Davet e-postası dışarıya gider: tek işletme yüzlerce yabancı adrese yazamasın.
    public const int MaxPending = 200;

    private static readonly CompareInfo Turkish = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;
    private static readonly string[] Colors = ["#22C55E", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"];

    private readonly IShiftDbContext _db;
    private readonly IInvitationService _invites;

    public InviteStaffListHandler(IShiftDbContext db, IInvitationService invites)
    {
        _db = db;
        _invites = invites;
    }

    public async Task<IReadOnlyList<StaffRowResult>> Handle(InviteStaffListCommand r, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == r.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        var role = await _db.Roles.FirstOrDefaultAsync(x => x.Type == RoleType.Staff, ct)
            ?? throw new InvalidOperationException("Rol bulunamadı.");
        if (await _db.Users.CountAsync(UserStates.Pending, ct) + r.Rows.Count > MaxPending)
            throw new InvalidOperationException($"Hesabını açmamış en çok {MaxPending} kişi eklenebilir. Önce bekleyenlerin hesabını açmasını bekle.");

        var emails = r.Rows.Select(x => EmailText.Clean(x.Email ?? "")).ToList();
        // Giriş e-postayı bütün işletmelerde arar, bu yüzden benzersizliğe de bütün işletmelerde bakılır.
        var taken = (await _db.Users.IgnoreQueryFilters().Where(u => u.Email != null && emails.Contains(u.Email.ToLower()))
            .Select(u => u.Email!.ToLower()).ToListAsync(ct)).ToHashSet();
        var team = (await _db.Users.Where(u => u.Email != null && emails.Contains(u.Email.ToLower()))
            .Select(u => u.Email!.ToLower()).ToListAsync(ct)).ToHashSet();
        var positions = await _db.Positions.ToListAsync(ct);

        var results = new StaffRowResult[r.Rows.Count];
        var added = new List<(int Index, User User)>();
        var seen = new HashSet<string>();
        for (var i = 0; i < r.Rows.Count; i++)
        {
            var (name, email, wanted) = (r.Rows[i].FullName?.Trim() ?? "", emails[i], r.Rows[i].Position?.Trim() ?? "");
            var problem =
                name.Length == 0 ? "Ad soyad eksik."
                : name.Length > 200 ? "Ad soyad çok uzun."
                : email.Length > 0 && !EmailText.IsValid(email) ? "E-posta geçersiz."
                : email.Length > 0 && !seen.Add(email) ? "Bu e-posta listede iki kez var."
                : email.Length > 0 && team.Contains(email) ? "Zaten ekipte."
                : email.Length > 0 && taken.Contains(email) ? "Bu e-posta başka bir hesapta kullanılıyor."
                : wanted.Length > 100 ? "Pozisyon adı çok uzun."
                : null;

            Position? position = null;
            if (problem is null && wanted.Length > 0)
            {
                position = positions.FirstOrDefault(p => Turkish.Compare(p.Name, wanted, CompareOptions.IgnoreCase) == 0);
                if (position is { IsActive: false }) problem = $"{position.Name} pozisyonu kapalı. Başka bir pozisyon seç.";
                else if (position is null)
                {
                    position = new Position { Name = wanted, ColorCode = Colors[positions.Count % Colors.Length] };
                    _db.Positions.Add(position);
                    positions.Add(position);
                }
            }
            if (problem is not null)
            {
                results[i] = new StaffRowResult(StaffRowOutcome.Rejected, problem);
                continue;
            }

            var user = new User { FullName = name, Email = email.Length == 0 ? null : email, PasswordHash = string.Empty, PositionId = position?.Id, IsActive = false };
            _db.Users.Add(user);
            _db.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
            _db.UserBranches.Add(new UserBranch { UserId = user.Id, BranchId = r.BranchId });
            added.Add((i, user));
        }

        if (added.Count > 0)
        {
            var (items, _) = await StaffListRules.TemplateAsync(_db, StaffListKind.Entry, ct);
            foreach (var (_, user) in added) StaffListRules.Add(_db, user.Id, StaffListKind.Entry, null, items);
            // Bekleyen bütün ekler burada yazılır; e-postası olmayana davet gitmez.
            var failed = await _invites.SendInvitesAsync(added.Select(a => a.User).Where(u => u.Email != null).ToList(), ct);
            foreach (var (index, user) in added)
                results[index] = user.Email is null ? new StaffRowResult(StaffRowOutcome.Added, null)
                    : failed.Contains(user.Id)
                    ? new StaffRowResult(StaffRowOutcome.MailFailed, "Eklendi ama davet e-postası gönderilemedi. Ekip sayfasından yeniden gönder.")
                    : new StaffRowResult(StaffRowOutcome.Invited, null);
        }
        return results;
    }
}
