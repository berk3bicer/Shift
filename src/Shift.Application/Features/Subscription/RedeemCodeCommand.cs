using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Subscription;

// Kodun saklanan ve karşılaştırılan hali.
public static class CardCodeText
{
    // Büyük harf, yalnız ASCII harf ve rakam: "tst-347" ile "TST 347" aynı koddur.
    public static string Normalize(string? code)
        => new((code ?? "").ToUpperInvariant().Where(char.IsAsciiLetterOrDigit).ToArray());

    // Karttaki gibi okunsun: 6 karakterlik kod "TST-347" yazılır.
    public static string Display(string code) => code.Length == 6 ? $"{code[..3]}-{code[3..]}" : code;
}

public record RedeemCodeCommand(string Code) : IRequest<RedeemCodeResult>;

public record RedeemCodeResult(int Days, SubscriptionStatus Status);

public class RedeemCodeValidator : AbstractValidator<RedeemCodeCommand>
{
    public RedeemCodeValidator()
        => RuleFor(c => c.Code).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Kodu yaz.")
            .MaximumLength(32).WithMessage("Kod geçersiz.");
}

// Aynı işletmeden eş zamanlı iki istek TenantLockBehavior'da sıraya girer. Aynı kodu iki AYRI işletme
// isterse kilit ayırmaz: UsedAt eşzamanlılık alanıdır, geç kalanın kaydı bütünüyle geri alınır.
public class RedeemCodeHandler : IRequestHandler<RedeemCodeCommand, RedeemCodeResult>
{
    private const string AlreadyUsed = "Bu kod daha önce kullanılmış.";

    private readonly IShiftDbContext _db;
    private readonly ITenantProvider _tenant;

    public RedeemCodeHandler(IShiftDbContext db, ITenantProvider tenant)
    {
        _db = db;
        _tenant = tenant;
    }

    public async Task<RedeemCodeResult> Handle(RedeemCodeCommand request, CancellationToken ct)
    {
        var id = _tenant.GetTenantId();
        var tenant = await _db.Tenants.FirstAsync(t => t.Id == id, ct);
        if (!tenant.IsActive)
            throw new InvalidOperationException("Hesabın askıda olduğu için kod kullanılamıyor. Bizimle iletişime geç.");

        var text = CardCodeText.Normalize(request.Code);
        var code = text.Length == 0 ? null : await _db.CardCodes.FirstOrDefaultAsync(c => c.Code == text, ct);
        if (code is null)
            throw new InvalidOperationException("Bu kod geçerli değil. Karttaki kodu kontrol et.");
        if (code.UsedAt is not null)
            throw new InvalidOperationException(AlreadyUsed);
        if (await _db.SubscriptionEvents.AnyAsync(e => e.TenantId == id && e.Type == SubscriptionEventType.CodeUsed, ct))
            throw new InvalidOperationException("Bu işletme daha önce bir kart kodu kullandı.");

        var now = DateTime.UtcNow;
        code.UsedAt = now;
        code.UsedByTenantId = id;
        SubscriptionRules.AddDays(tenant, code.Days, now);
        // Kodun kendisi ve kullananın e-postası işlem geçmişine yazılmaz.
        _db.SubscriptionEvents.Add(new SubscriptionEvent
        {
            TenantId = id!.Value, Type = SubscriptionEventType.CodeUsed, Days = code.Days,
            EndsAt = SubscriptionRules.End(tenant), By = "Kart kodu"
        });
        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new InvalidOperationException(AlreadyUsed);
        }
        return new RedeemCodeResult(code.Days, SubscriptionRules.Of(tenant, now));
    }
}
