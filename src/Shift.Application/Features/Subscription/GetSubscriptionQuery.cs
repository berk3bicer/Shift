using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;

namespace Shift.Application.Features.Subscription;

// Sahibin "Abonelik" sayfası: durum, şube şube ücret ve nasıl ödeneceği.
public record GetSubscriptionQuery : IRequest<SubscriptionDto>;

public record SubscriptionDto(
    string BusinessName, SubscriptionStatus Status, List<BranchPriceDto> Branches, decimal MonthlyTotal,
    IReadOnlyList<Pricing.Tier> Tiers, BillingInfo Billing);

public record BranchPriceDto(Guid Id, string Name, int People, decimal Monthly);

// Ödeme bilgisi (Billing ayarları). Boş alan gösterilmez. ContactEmail'e yeni kayıt haberi de gider (NewSignupNotice).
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
        var branches = (await _db.Branches.OrderBy(b => b.CreatedAt)
                .Select(b => new { b.Id, b.Name, People = _db.UserBranches.Count(ub => ub.BranchId == b.Id && ub.User.IsActive) })
                .ToListAsync(ct))
            .Select(b => new BranchPriceDto(b.Id, b.Name, b.People, Pricing.MonthlyFor(b.People))).ToList();
        return new SubscriptionDto(tenant.Name, SubscriptionRules.Of(tenant, DateTime.UtcNow), branches,
            branches.Sum(b => b.Monthly), Pricing.Tiers, _billing);
    }
}
