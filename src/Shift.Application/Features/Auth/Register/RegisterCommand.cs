using System.Text.Json.Serialization;
using MediatR;

namespace Shift.Application.Features.Auth.Register;

// Yeni işletme sahibi kaydı: yeni Tenant + ilk User (Owner) yaratır.
public record RegisterCommand(
    string BusinessName,
    int BusinessType,
    string FullName,
    string Email,
    string Password,
    string? KvkkVersion,   // gösterilen KVKK metni ve koşulların sürümü
    string? Phone = null,
    bool TermsAccepted = false // kullanım koşulları; KVKK metninden ayrı kutu
) : IRequest<RegisterResult>
{
    // Sunucu doldurur (AuthController); istek gövdesinden okunmaz.
    [JsonIgnore] public string? ClientIp { get; init; }
}

public record RegisterResult(Guid TenantId, Guid UserId);