using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Auth.ResendVerification;

// Oturumdaki kişiye yeni doğrulama bağlantısı; öncekiler geçersiz olur.
public record ResendVerificationCommand : IRequest;

public class ResendVerificationHandler : IRequestHandler<ResendVerificationCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly EmailVerificationService _verification;

    public ResendVerificationHandler(IShiftDbContext db, ICurrentUserProvider currentUser, EmailVerificationService verification)
    {
        _db = db;
        _currentUser = currentUser;
        _verification = verification;
    }

    public async Task Handle(ResendVerificationCommand request, CancellationToken ct)
    {
        var id = _currentUser.GetUserId();
        var user = await _db.Users.FirstAsync(u => u.Id == id, ct);
        if (user.EmailVerifiedAt is not null) return;
        await LinkMailLimit.EnsureAsync(_db, user.Id, ct);
        await _verification.SendAsync(user, ct);
    }
}
