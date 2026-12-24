using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Tasks.Reply;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ChecklistRuns.Comment;

// Listeyi yapanın bir maddeye yazdığı not ("iki kasa süt kaldı"). İşaretlemeden bağımsızdır, işaret
// kalksa da durur; maddede tek not vardır, boş gönderilirse silinir. "Yapılamadı" nedeni ayrıdır (Note).
public record CommentChecklistItemCommand(Guid RunId, Guid ItemId, string? Text) : IRequest;

public class CommentChecklistItemValidator : AbstractValidator<CommentChecklistItemCommand>
{
    public CommentChecklistItemValidator() =>
        RuleFor(x => x.Text).MaximumLength(500).WithMessage("Not en çok 500 karakter olabilir.");
}

public class CommentChecklistItemHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<CommentChecklistItemCommand>
{
    public async Task Handle(CommentChecklistItemCommand request, CancellationToken ct)
    {
        var item = await db.ChecklistRunItems.Include(i => i.ChecklistRun)
            .FirstOrDefaultAsync(i => i.Id == request.ItemId && i.ChecklistRunId == request.RunId, ct)
            ?? throw new InvalidOperationException("Madde bu listede bulunamadı.");
        var run = item.ChecklistRun;
        Measurements.EnsureOpen(run.InLogbook, run.RunDate);

        var me = currentUser.GetUserId();
        var text = string.IsNullOrWhiteSpace(request.Text) ? null : request.Text.Trim();
        if (text == item.Comment) return;
        item.Comment = text;
        item.CommentByUserId = text is null ? null : me;
        run.UpdatedAt = DateTime.UtcNow;

        // Süren listenin notları tamamlanma bildirimiyle gider; bittikten sonra yazılan kendi bildirimini ister.
        if (text is not null && run.CompletedAt is not null)
        {
            var name = await db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstOrDefaultAsync(ct);
            await Notifier.AddToManagersAsync(db, run.BranchId, me, Permission.Checklists, NotificationType.ChecklistCompleted,
                $"{name}, {run.ChecklistName} listesine not yazdı. {item.Text}: {ReplyTaskHandler.Short(text)}", run.Id, ct);
        }
        await db.SaveChangesAsync(ct);
    }

    // Tamamlanma bildiriminin sonuna: tek not okunur, birden çoğu sayılır.
    internal static string Summary(IReadOnlyCollection<ChecklistRunItem> items)
    {
        var noted = items.Where(i => i.Comment is not null).ToList();
        return noted.Count switch
        {
            0 => "",
            1 => $" Not, {noted[0].Text}: {ReplyTaskHandler.Short(noted[0].Comment!)}",
            _ => $" {noted.Count} maddeye not yazıldı."
        };
    }
}
