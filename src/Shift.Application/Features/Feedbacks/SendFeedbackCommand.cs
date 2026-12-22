using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Feedbacks;

// "Bize yaz": işletme sahibinin mesajı kurucunun yönetim ekranına düşer.
public record SendFeedbackCommand(FeedbackKind Kind, string Text) : IRequest;

public class SendFeedbackValidator : AbstractValidator<SendFeedbackCommand>
{
    public SendFeedbackValidator()
    {
        RuleFor(x => x.Kind).IsInEnum();
        RuleFor(x => x.Text).NotEmpty().WithMessage("Mesajını yaz.")
            .MaximumLength(2000).WithMessage("Mesaj en fazla 2000 karakter olabilir.");
    }
}

public class SendFeedbackHandler : IRequestHandler<SendFeedbackCommand>
{
    public const int DailyLimit = 20;

    private readonly IShiftDbContext _db;
    private readonly ITenantProvider _tenant;
    private readonly ICurrentUserProvider _currentUser;

    public SendFeedbackHandler(IShiftDbContext db, ITenantProvider tenant, ICurrentUserProvider currentUser)
    {
        _db = db;
        _tenant = tenant;
        _currentUser = currentUser;
    }

    public async Task Handle(SendFeedbackCommand request, CancellationToken ct)
    {
        var since = DateTime.UtcNow.AddDays(-1);
        if (await _db.Feedbacks.CountAsync(f => f.CreatedAt > since, ct) >= DailyLimit)
            throw new InvalidOperationException("Bugün çok sayıda mesaj gönderdin. Yarın tekrar dene.");

        _db.Feedbacks.Add(new Feedback
        {
            TenantId = _tenant.GetTenantId()!.Value,
            UserId = _currentUser.GetUserId()!.Value,
            Kind = request.Kind,
            Text = request.Text.Trim()
        });
        await _db.SaveChangesAsync(ct);
    }
}
