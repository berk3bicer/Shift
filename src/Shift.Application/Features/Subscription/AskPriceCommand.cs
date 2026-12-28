using FluentValidation;
using MediatR;
using Microsoft.Extensions.Logging;
using Shift.Application.Common;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Subscription;

// Tanıtım sitesindeki "Fiyat iste" formu. Oturumsuzdur; istek yönetim ekranına düşer, posta kutumuza haber gider.
public record AskPriceCommand(
    string Name, string Business, string Email, string? Phone,
    int People, int Branches, int Type, int Needs, string? Message) : IRequest;

public class AskPriceValidator : AbstractValidator<AskPriceCommand>
{
    // Sitedeki sürgünün sonu; bu değer "40 ve üzeri" demektir.
    public const int MaxPeople = 40, MaxBranches = 50, MaxMessage = 1000;

    public AskPriceValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("Adını yaz.").MaximumLength(150).WithMessage("Adın çok uzun.");
        RuleFor(x => x.Business).NotEmpty().WithMessage("İşletmenin adını yaz.").MaximumLength(150).WithMessage("İşletme adı çok uzun.");
        RuleFor(x => x.Email).Must(EmailText.IsValid).WithMessage("E-postanı kontrol et.");
        RuleFor(x => x.Phone).Must(PhoneNumbers.IsValid).WithMessage("Telefon numaranı kontrol et ya da boş bırak.");
        RuleFor(x => x.People).InclusiveBetween(1, MaxPeople).WithMessage("Kişi sayısını seç.");
        RuleFor(x => x.Branches).InclusiveBetween(1, MaxBranches).WithMessage("Şube sayısını seç.");
        RuleFor(x => x.Type).Must(t => Enum.IsDefined((BusinessType)t)).WithMessage("İşletmenin alanını seç.");
        RuleFor(x => x.Needs).InclusiveBetween(0, (int)PriceNeed.All).WithMessage("Seçimlerini kontrol et.");
        RuleFor(x => x.Message).MaximumLength(MaxMessage).WithMessage($"Notun en çok {MaxMessage} karakter olabilir.");
    }
}

public class AskPriceHandler(
    IShiftDbContext db, IEmailSender email, AppUrlOptions appUrl, BillingInfo billing, ILogger<AskPriceHandler> log)
    : IRequestHandler<AskPriceCommand>
{
    public async Task Handle(AskPriceCommand r, CancellationToken ct)
    {
        var request = new PriceRequest
        {
            Name = r.Name.Trim(), Business = r.Business.Trim(), Email = EmailText.Clean(r.Email), Phone = PhoneNumbers.Clean(r.Phone),
            People = r.People, Branches = r.Branches, Type = (BusinessType)r.Type, Needs = (PriceNeed)r.Needs,
            Message = string.IsNullOrWhiteSpace(r.Message) ? null : r.Message.Trim(),
        };
        db.PriceRequests.Add(request);
        await db.SaveChangesAsync(ct);
        await NotifyAsync(request, ct);
    }

    // İstek kaydedildi: haber gitmese de ziyaretçiye hata gösterilmez.
    // Ad, e-posta, telefon ve not yazılmaz; silinmesi gereken tek yer yönetim ekranı kalsın.
    private async Task NotifyAsync(PriceRequest r, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(billing.ContactEmail)) return;
        var business = EmailText.Name(r.Business);
        var people = r.People >= AskPriceValidator.MaxPeople ? $"{AskPriceValidator.MaxPeople} ve üzeri" : $"{r.People}";
        try
        {
            await email.SendAsync(
                billing.ContactEmail,
                $"Fiyat isteği: {business}",
                EmailLayout.Build(
                    appUrl, $"Fiyat isteği: {business}", null,
                    [$"{business} fiyat istedi. {people} kişi, {r.Branches} şube."],
                    "Yönetimde aç", appUrl.Page("/yonetim/istekler"),
                    "Adı, e-postası ve yazdıkları yönetim ekranında."),
                ct);
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Fiyat isteği haberi gönderilemedi: {RequestId}", r.Id);
        }
    }
}
