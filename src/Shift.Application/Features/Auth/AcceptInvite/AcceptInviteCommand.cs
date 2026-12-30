using System.Text.Json.Serialization;
using MediatR;

namespace Shift.Application.Features.Auth.AcceptInvite;

// Davet linkindeki ham token + personelin seçtiği şifre. Anonim uç: davetli henüz
// login olamaz (IsActive=false). Başarıda e-posta döner → FE login formunu doldurur.
// Email yalnız yüz yüze kodda okunur; e-posta davetinde yok sayılır.
public record AcceptInviteCommand(string Token, string Password, string? KvkkVersion, string? Email = null) : IRequest<AcceptInviteResult>
{
    // Sunucu doldurur (AuthController); istek gövdesinden okunmaz.
    [JsonIgnore] public string? ClientIp { get; init; }
}

public record AcceptInviteResult(string Email);
