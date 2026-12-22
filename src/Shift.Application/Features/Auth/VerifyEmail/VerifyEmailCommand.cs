using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Security;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.VerifyEmail;

// E-postadaki bağlantı (oturumsuz: bağlantı başka cihazda açılabilir).
public record VerifyEmailCommand(string Token) : IRequest;

public class VerifyEmailValidator : AbstractValidator<VerifyEmailCommand>
{
    public VerifyEmailValidator() => RuleFor(x => x.Token).NotEmpty();
}

public class VerifyEmailHandler : IRequestHandler<VerifyEmailCommand>
{
    private readonly IShiftDbContext _db;

    public VerifyEmailHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(VerifyEmailCommand request, CancellationToken ct)
    {
        var hash = TokenHasher.Hash(request.Token);
        var token = await _db.OneTimeTokens.IgnoreQueryFilters().Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash && t.Purpose == TokenPurpose.EmailVerify, ct);
        if (token is null || !token.IsActive)
            throw new InvalidOperationException("Bağlantının süresi dolmuş ya da kullanılmış. Panelden yenisini iste.");

        token.IsUsed = true;
        token.User.EmailVerifiedAt ??= DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }
}
