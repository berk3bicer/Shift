using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Pulse;

public record SayThanksCommand(Guid BranchId, Guid UserId, DateOnly WorkDate, string Message) : IRequest;
public record MyThanksQuery() : IRequest<IReadOnlyList<ThanksDto>>;
public record ThanksDto(Guid Id, Guid ToUserId, string ToName, string FromName, DateOnly WorkDate, string Message, DateTime CreatedAt);

public class SayThanksValidator : AbstractValidator<SayThanksCommand>
{
    public const int MaxDaysBack = 31;

    public SayThanksValidator()
    {
        RuleFor(x => x.Message).Must(m => m?.Trim().Length is >= 3 and <= 280).WithMessage("Teşekkür 3 ile 280 karakter arasında olmalı.");
        RuleFor(x => x.WorkDate).Must(d =>
        {
            var today = DateOnly.FromDateTime(BusinessTime.Now());
            return d <= today && d >= today.AddDays(-MaxDaysBack);
        }).WithMessage("Son bir ay içinden bir gün seç.");
    }
}

public class ThanksHandlers : IRequestHandler<SayThanksCommand>, IRequestHandler<MyThanksQuery, IReadOnlyList<ThanksDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ThanksHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(SayThanksCommand request, CancellationToken ct)
    {
        var me = _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");
        if (me == request.UserId) throw new InvalidOperationException("Kendine teşekkür gönderemezsin.");
        if (!await _db.Users.AnyAsync(u => u.Id == request.UserId && u.IsActive, ct))
            throw new InvalidOperationException("Bu kişi artık ekipte değil.");
        var message = request.Message.Trim();
        // Çift dokunuş aynı teşekkürü iki kez göndermesin.
        if (await _db.ShiftThanks.AnyAsync(t => t.FromUserId == me && t.ToUserId == request.UserId
                && t.WorkDate == request.WorkDate && t.Message == message, ct)) return;

        var thanks = new ShiftThanks { BranchId = request.BranchId, FromUserId = me, ToUserId = request.UserId, WorkDate = request.WorkDate, Message = message };
        _db.ShiftThanks.Add(thanks);
        var from = await _db.Users.Where(u => u.Id == me).Select(u => u.FullName).FirstAsync(ct);
        Notifier.Add(_db, request.UserId, NotificationType.ThanksReceived, $"{from}: {message}", thanks.Id, branchId: thanks.BranchId);
        await _db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<ThanksDto>> Handle(MyThanksQuery request, CancellationToken ct)
    {
        var me = _currentUser.GetUserId();
        return await _db.ShiftThanks.Where(t => t.ToUserId == me).OrderByDescending(t => t.CreatedAt).Take(50)
            .Select(t => new ThanksDto(t.Id, t.ToUserId, t.ToUser.FullName, t.FromUser.FullName, t.WorkDate, t.Message, t.CreatedAt))
            .ToListAsync(ct);
    }
}
