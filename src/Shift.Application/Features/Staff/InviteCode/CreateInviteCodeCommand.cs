using MediatR;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Staff.InviteCode;

// Yüz yüze davet: kişi ekrandaki kodu kendi telefonuyla okutur, e-posta ve şifresini kendi yazar.
public record CreateInviteCodeCommand(Guid UserId) : IRequest<InviteCodeResult>;

public record InviteCodeResult(string Url, DateTime ExpiresAt);

public class CreateInviteCodeHandler(IShiftDbContext db, IInvitationService invites)
    : IRequestHandler<CreateInviteCodeCommand, InviteCodeResult>
{
    public async Task<InviteCodeResult> Handle(CreateInviteCodeCommand request, CancellationToken ct)
    {
        var user = await PendingStaff.FindAsync(db, request.UserId, ct);
        var (url, expiresAt) = await invites.CreateCodeAsync(user, ct);
        return new InviteCodeResult(url, expiresAt);
    }
}
