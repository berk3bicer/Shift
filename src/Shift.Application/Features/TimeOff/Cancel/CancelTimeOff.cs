using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeOff.Cancel;

// Kişi henüz karar verilmemiş talebinden vazgeçer. Kayıt silinmez, geçmişte görünür.
public record WithdrawTimeOffCommand(Guid Id) : IRequest;

// Yönetici onaylanmış izni iptal eder: planlar değişti ya da yanlışlıkla onaylandı.
// Yetki kararı veren kişiyle aynıdır (AccessPolicy). İzin çizelgeyi artık etkilemez.
public record CancelTimeOffCommand(Guid Id) : IRequest;

public class CancelTimeOffHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    : IRequestHandler<WithdrawTimeOffCommand>, IRequestHandler<CancelTimeOffCommand>
{
    public async Task Handle(WithdrawTimeOffCommand request, CancellationToken ct)
    {
        var timeOff = await FindAsync(request.Id, ct);
        if (timeOff.UserId != Me)
            throw new ForbiddenAccessException("Yalnızca kendi talebini geri çekebilirsin.");
        if (timeOff.Status == TimeOffStatus.Approved)
            throw new InvalidOperationException("Bu izin onaylandı. İptal için yöneticinle konuş.");
        if (timeOff.Status != TimeOffStatus.Pending)
            throw new InvalidOperationException("Bu talep zaten sonuçlanmış.");

        Close(timeOff);
        await db.SaveChangesAsync(ct);
    }

    public async Task Handle(CancelTimeOffCommand request, CancellationToken ct)
    {
        var me = Me;
        var timeOff = await FindAsync(request.Id, ct);
        if (timeOff.Status != TimeOffStatus.Approved)
            throw new InvalidOperationException("Yalnızca onaylanmış izin iptal edilebilir.");

        Close(timeOff);
        timeOff.DecidedByUserId = me;
        if (timeOff.UserId != me)
            Notifier.Add(db, timeOff.UserId, NotificationType.TimeOffCancelled,
                $"{DateText.Days(timeOff.StartDate, timeOff.EndDate)} iznin iptal edildi.", timeOff.Id);
        await db.SaveChangesAsync(ct);
    }

    private Guid Me => currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    private async Task<TimeOffRequest> FindAsync(Guid id, CancellationToken ct)
        => await db.TimeOffRequests.FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new KeyNotFoundException("İzin talebi bulunamadı.");

    private static void Close(TimeOffRequest t)
    {
        t.Status = TimeOffStatus.Cancelled;
        t.UpdatedAt = DateTime.UtcNow;
    }
}
