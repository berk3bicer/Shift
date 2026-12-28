using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Subscription;

// Sahibin "Abonelik" sayfası: durum, şube şube kişi sayısı ve bize nasıl ulaşılacağı.
// Ücret YAZILMAZ: fiyat konuşularak verilir, rakam yalnız yönetim ekranındadır.
public record GetSubscriptionQuery : IRequest<SubscriptionDto>;

public record SubscriptionDto(
    string BusinessName, SubscriptionStatus Status, List<BranchPeopleDto> Branches, BillingInfo Billing,
    DateTime? CodeUsedAt, bool CodeOpen);

public record BranchPeopleDto(Guid Id, string Name, int People);

// Ödeme bilgisi (Billing ayarları). Boş alan gösterilmez. ContactEmail'e yeni kayıt haberi ve fiyat isteği de gider.
public record BillingInfo(string? AccountName, string? Iban, string? ContactEmail, string? ContactPhone);

public class GetSubscriptionHandler : IRequestHandler<GetSubscriptionQuery, SubscriptionDto>
{
    private readonly IShiftDbContext _db;
    private readonly ITenantProvider _tenant;
    private readonly BillingInfo _billing;

    public GetSubscriptionHandler(IShiftDbContext db, ITenantProvider tenant, BillingInfo billing)
    {
        _db = db;
        _tenant = tenant;
        _billing = billing;
    }

    public async Task<SubscriptionDto> Handle(GetSubscriptionQuery request, CancellationToken ct)
    {
        var id = _tenant.GetTenantId();
        var tenant = await _db.Tenants.AsNoTracking().FirstAsync(t => t.Id == id, ct);
        // Kişi = hesabı açık olan. Daveti bekleyen ve pasif sayılmaz.
        var branches = await _db.Branches.OrderBy(b => b.CreatedAt)
            .Select(b => new BranchPeopleDto(b.Id, b.Name, _db.UserBranches.Count(ub => ub.BranchId == b.Id && ub.User.IsActive)))
            .ToListAsync(ct);
        var codeUsedAt = await _db.SubscriptionEvents.Where(e => e.TenantId == id && e.Type == SubscriptionEventType.CodeUsed)
            .Select(e => (DateTime?)e.CreatedAt).FirstOrDefaultAsync(ct);
        return new SubscriptionDto(tenant.Name, SubscriptionRules.Of(tenant, DateTime.UtcNow), branches, _billing,
            codeUsedAt, await _db.CardCodes.AnyAsync(c => c.UsedAt == null, ct));
    }
}
