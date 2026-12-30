using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Push;

// Cihaz aboneliği: aynı endpoint tekrar gelirse güncellenir (kullanıcı/anahtar değişmiş olabilir).
// Sonuç: adres sunucuda yeni mi. Cihaz "ben bunu kaydetmiştim" diyorsa sunucu ölü sayıp silmiştir
// (404/410) ve cihaz yeni adres alır (web/lib/push-client.ts syncPush).
// ConsentVersion: kişinin açık rıza metnini okuyup verdiği an gösterilen sürüm. Yalnız "Bildirimleri aç" ile gelir;
// cihazın kendi kendine yenilediği abonelikte (syncPush) boştur ve yeni rıza kaydı yazılmaz; ama yeni bir adres ancak kişinin son rıza kaydı "verdi" ise eklenir.
public record SubscribePushCommand(string Endpoint, string P256dh, string Auth, string? UserAgent,
    string? ConsentVersion = null, string? ClientIp = null) : IRequest<bool>;
// Withdraw: kişi rızasını geri aldı: BÜTÜN cihazlarının adresi silinir, kayıt yazılır.
// false: yalnız bu cihaz kapanır (kişi öyle seçti ya da çıkış/cihaz temizliği), rıza sürer.
public record UnsubscribePushCommand(string Endpoint, bool Withdraw = false, string? ClientIp = null) : IRequest;

public class SubscribePushValidator : AbstractValidator<SubscribePushCommand>
{
    public SubscribePushValidator()
    {
        RuleFor(x => x.Endpoint).NotEmpty().MaximumLength(1000).Must(e => e.StartsWith("https://"))
            .WithMessage("Geçersiz push adresi.");
        RuleFor(x => x.P256dh).NotEmpty().MaximumLength(300);
        RuleFor(x => x.Auth).NotEmpty().MaximumLength(100);
        RuleFor(x => x.ConsentVersion).Must(KvkkText.IsCurrent).When(x => x.ConsentVersion is not null)
            .WithMessage("Rıza metni yenilenmiş. Sayfayı yenileyip metni yeniden oku.");
    }
}

public class PushHandlers : IRequestHandler<SubscribePushCommand, bool>, IRequestHandler<UnsubscribePushCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly ITenantProvider _tenant;

    public PushHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, ITenantProvider tenant)
    {
        _db = db;
        _currentUser = currentUser;
        _tenant = tenant;
    }

    public async Task<bool> Handle(SubscribePushCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        // Adres CİHAZA aittir. Cihazda artık bu kişi oturum açtıysa abonelik ona geçer; önceki kişi
        // başka işletmeden olabilir, o yüzden işletme filtresi dışında aranır.
        var existing = await _db.PushSubscriptions.IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Endpoint == request.Endpoint, ct);
        if (request.ConsentVersion is null)
        {
            // Cihazın kendi kendine yenilemesi (syncPush). Rızasını geri alan kişi hiçbir cihazda yenilenmez; yeni bir adres
            // ya da başkasından kalan cihaz ancak kişinin kendi rızası varsa ona bağlanır.
            var last = await PushConsent.LastAsync(_db, userId, ct);
            if (last == ConsentSource.PushWithdrawn || (last != ConsentSource.Push && existing?.UserId != userId))
            {
                // Bu cihaz artık başkasının elinde: eski sahibinin bildirimleri buraya gelmesin.
                if (existing is not null)
                {
                    _db.PushSubscriptions.Remove(existing);
                    await _db.SaveChangesAsync(ct);
                }
                throw new InvalidOperationException("Telefon bildirimi için açık rıza gerekli. Bildirimleri açarak rıza metnini oku.");
            }
        }
        if (existing is null)
        {
            _db.PushSubscriptions.Add(new PushSubscription
            {
                UserId = userId, Endpoint = request.Endpoint, P256dh = request.P256dh,
                Auth = request.Auth, UserAgent = request.UserAgent?[..Math.Min(request.UserAgent.Length, 300)]
            });
        }
        else
        {
            existing.UserId = userId;
            existing.TenantId = _tenant.GetTenantId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
            existing.P256dh = request.P256dh;
            existing.Auth = request.Auth;
        }
        if (request.ConsentVersion is not null)
            _db.ConsentRecords.Add(new ConsentRecord
            {
                TenantId = _tenant.GetTenantId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı."),
                UserId = userId, TextVersion = request.ConsentVersion, Source = ConsentSource.Push, IpAddress = request.ClientIp
            });
        await _db.SaveChangesAsync(ct);
        return existing is null;
    }

    public async Task Handle(UnsubscribePushCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        var gone = await _db.PushSubscriptions
            .Where(p => p.UserId == userId && (request.Withdraw || p.Endpoint == request.Endpoint)).ToListAsync(ct);
        _db.PushSubscriptions.RemoveRange(gone);
        if (request.Withdraw)
            _db.ConsentRecords.Add(new ConsentRecord
            {
                TenantId = _tenant.GetTenantId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı."),
                UserId = userId, TextVersion = KvkkText.Version, Source = ConsentSource.PushWithdrawn, IpAddress = request.ClientIp
            });
        if (gone.Count > 0 || request.Withdraw) await _db.SaveChangesAsync(ct);
    }
}
