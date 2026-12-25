using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.Reply;

// Görevi yapanın yöneticiye yazdığı kısa cevap ("süt az geldi, iki kasa eksik"). Görevde tek cevap durur,
// yenisi eskisinin yerine geçer; boş gönderilirse silinir. Yönetici bunu tamamlanma bildiriminde ve panoda okur.
public record ReplyTaskCommand(Guid Id, string? Text) : IRequest;

public class ReplyTaskValidator : AbstractValidator<ReplyTaskCommand>
{
    public ReplyTaskValidator() =>
        RuleFor(x => x.Text).MaximumLength(500).WithMessage("Cevap en çok 500 karakter olabilir.");
}

public class ReplyTaskHandler : IRequestHandler<ReplyTaskCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ReplyTaskHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(ReplyTaskCommand request, CancellationToken ct)
    {
        var task = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == request.Id, ct)
            ?? throw new InvalidOperationException("Görev bulunamadı.");
        var me = _currentUser.GetUserId();
        var text = string.IsNullOrWhiteSpace(request.Text) ? null : request.Text.Trim();
        if (text == task.Reply) return;

        task.Reply = text;
        task.ReplyByUserId = text is null ? null : me;
        task.UpdatedAt = DateTime.UtcNow;

        // Bitmemiş görevin cevabı tamamlanma bildirimiyle gider (MoveTaskHandler). Bittikten sonra yazılan
        // ise kendi bildirimini ister, yoksa yönetici görmezdi.
        if (text is not null && task.Status == TaskItemStatus.Done && task.CreatedByUserId is { } creatorId && creatorId != me)
        {
            var name = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            _db.Notifications.Add(new Notification
            {
                UserId = creatorId,
                Type = NotificationType.TaskCompleted,
                Message = $"{name} \"{task.Title}\" görevine cevap yazdı: {Short(text)}",
                RelatedEntityId = task.Id,
                BranchId = task.BranchId,
            });
        }

        await _db.SaveChangesAsync(ct);
    }

    // Kilit ekranına sığacak kadarı; tamamı görev kartındadır.
    internal static string Short(string text)
    {
        var line = string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return line.Length <= 140 ? line : line[..139].TrimEnd() + "…";
    }
}
