using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Auth.InviteInfo;

// Davet ekranı açılırken: kim, hangi ekip ve e-posta sorulacak mı. Anonim; anahtar davet token'ıdır.
public record InviteInfoQuery(string Token) : IRequest<InviteInfoResult>;

// AsksEmail yalnız yüz yüze kodda; Email o durumda kayıtlı adres varsa ön dolgu.
public record InviteInfoResult(string FullName, string BusinessName, bool AsksEmail, string? Email);

public class InviteInfoHandler(IShiftDbContext db) : IRequestHandler<InviteInfoQuery, InviteInfoResult>
{
    public async Task<InviteInfoResult> Handle(InviteInfoQuery request, CancellationToken ct)
    {
        var token = await InviteTokens.FindAsync(db, request.Token, ct);
        var business = await db.Tenants.Where(t => t.Id == token.User.TenantId).Select(t => t.Name).FirstOrDefaultAsync(ct) ?? "";
        var asks = token.Purpose == TokenPurpose.InviteCode;
        return new InviteInfoResult(token.User.FullName, business, asks, asks ? token.User.Email : null);
    }
}
