using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.Screens;

// ── Kurulum (yönetici) ──

// Cihazı şube ekranı yapar. Anahtar yalnız burada, bir kez döner; cihazda çerezde durur.
public record CreateClockScreenCommand(Guid BranchId, string Name) : IRequest<CreatedClockScreen>;

public record CreatedClockScreen(Guid Id, string Token);

public class CreateClockScreenValidator : AbstractValidator<CreateClockScreenCommand>
{
    public CreateClockScreenValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty().WithMessage("Şube belirtilmeli.");
        RuleFor(x => x.Name).NotEmpty().WithMessage("Ekrana bir ad ver.")
            .MaximumLength(60).WithMessage("Ad en fazla 60 karakter olabilir.");
    }
}

public class CreateClockScreenHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    : IRequestHandler<CreateClockScreenCommand, CreatedClockScreen>
{
    public const int MaxPerBranch = 5;

    public async Task<CreatedClockScreen> Handle(CreateClockScreenCommand request, CancellationToken ct)
    {
        if (!await db.Branches.AnyAsync(b => b.Id == request.BranchId && b.IsActive, ct))
            throw new KeyNotFoundException("Şube bulunamadı.");
        if (await db.ClockScreens.CountAsync(s => s.BranchId == request.BranchId, ct) >= MaxPerBranch)
            throw new InvalidOperationException($"Bir şubede en fazla {MaxPerBranch} ekran olur. Kullanmadığını kaldır.");

        var token = TokenGenerator.Generate();
        var screen = new ClockScreen
        {
            BranchId = request.BranchId, Name = request.Name.Trim(), TokenHash = TokenHasher.Hash(token),
            CreatedByUserId = currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.")
        };
        db.ClockScreens.Add(screen);
        await db.SaveChangesAsync(ct);
        return new(screen.Id, token);
    }
}

public record ListClockScreensQuery(Guid BranchId) : IRequest<IReadOnlyList<ClockScreenDto>>;

// CreatedByName null: kuran kişinin hesabı silinmiş.
public record ClockScreenDto(Guid Id, string Name, DateTime CreatedAt, string? CreatedByName, DateTime? LastSeenAt);

public class ListClockScreensHandler(IShiftDbContext db) : IRequestHandler<ListClockScreensQuery, IReadOnlyList<ClockScreenDto>>
{
    public async Task<IReadOnlyList<ClockScreenDto>> Handle(ListClockScreensQuery request, CancellationToken ct)
        => await db.ClockScreens.Where(s => s.BranchId == request.BranchId).OrderBy(s => s.CreatedAt)
            .Select(s => new ClockScreenDto(s.Id, s.Name, s.CreatedAt,
                db.Users.Where(u => u.Id == s.CreatedByUserId).Select(u => u.FullName).FirstOrDefault(), s.LastSeenAt))
            .ToListAsync(ct);
}

// Kaldırılan cihaz bir sonraki kod isteğinde (en geç 20 sn) boş kalır.
public record RemoveClockScreenCommand(Guid Id) : IRequest;

public class RemoveClockScreenHandler(IShiftDbContext db) : IRequestHandler<RemoveClockScreenCommand>
{
    public async Task Handle(RemoveClockScreenCommand request, CancellationToken ct)
    {
        var screen = await db.ClockScreens.FirstOrDefaultAsync(s => s.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Ekran bulunamadı.");
        db.ClockScreens.Remove(screen);
        await db.SaveChangesAsync(ct);
    }
}

// ── Cihazın kendisi (oturumsuz) ──

// Kimlik cihazdaki anahtardır; yanıtta kod ve şube adından başka bir şey yoktur.
public record ClockScreenCodeQuery(string Token) : IRequest<ClockScreenCode>;

// Now: işletme duvar saati. Ekran cihazın kendi saatini değil, kayda yazılacak saati gösterir.
public record ClockScreenCode(Guid BranchId, string BranchName, string Token, int StepSeconds, int SecondsLeft, DateTime Now);

public class ClockScreenCodeHandler(IShiftDbContext db, IClockQrService qr) : IRequestHandler<ClockScreenCodeQuery, ClockScreenCode>
{
    public async Task<ClockScreenCode> Handle(ClockScreenCodeQuery request, CancellationToken ct)
    {
        var hash = TokenHasher.Hash(request.Token ?? "");
        // Oturum yok, işletme süzgeci de yok: satırı anahtar bulur. Kapatılan şube ve askıdaki işletme kod göstermez.
        var screen = await db.ClockScreens.IgnoreQueryFilters().Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.TokenHash == hash && s.Branch.IsActive && s.Branch.Tenant.IsActive, ct)
            ?? throw new UnauthorizedAccessException("Bu ekranın bağlantısı kaldırıldı.");

        var now = DateTime.UtcNow;
        if (screen.LastSeenAt is null || now - screen.LastSeenAt > TimeSpan.FromMinutes(5))
        {
            screen.LastSeenAt = now;
            await db.SaveChangesAsync(ct);
        }
        var code = qr.Issue(screen.BranchId, null);
        return new(screen.BranchId, screen.Branch.Name, code.Token, code.StepSeconds, code.SecondsLeft, BusinessTime.Now());
    }
}
