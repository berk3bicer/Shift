using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool.Withdraw;

// İki durum: vardiya havuzda (UpForGrabs) → yeniden yayında olur; sunma talebi yönetici onayı
// bekliyor → talep iptal edilir, vardiya zaten değişmemiştir. Havuz sonradan kapatılmış olsa da
// geri çekilebilir, yoksa vardiya havuzda asılı kalırdı.
public class WithdrawShiftHandler : IRequestHandler<WithdrawShiftCommand, Unit>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public WithdrawShiftHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<Unit> Handle(WithdrawShiftCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId()
            ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

        var shift = await _db.Shifts.FirstOrDefaultAsync(s => s.Id == request.ShiftId, ct)
            ?? throw new InvalidOperationException("Vardiya bulunamadı.");

        // Biri aldıysa vardiya artık onundur; ayrı mesaj, çünkü ekran açıkken en sık bu olur.
        var gave = await _db.ShiftSwaps
            .Where(s => s.ShiftId == shift.Id && s.RequestedByUserId == userId && s.Type == SwapType.Give
                     && (s.Status == SwapStatus.Pending || s.Status == SwapStatus.Approved))
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync(ct);
        if (shift.UserId != userId)
        {
            if (gave.Count > 0)
                throw new InvalidOperationException("Bu vardiyayı bir arkadaşın aldı; artık geri çekilemez.");
            throw new ForbiddenAccessException("Yalnızca kendi vardiyanı geri çekebilirsin.");
        }

        var inPool = shift.Status == ShiftStatus.UpForGrabs;
        var pending = gave.Where(s => s.Status == SwapStatus.Pending).ToList();
        if (!inPool && pending.Count == 0)
            throw new InvalidOperationException("Bu vardiya havuzda değil.");

        var now = DateTime.UtcNow;
        void Close(ShiftSwap swap, SwapStatus status)
        {
            swap.Status = status;
            swap.UpdatedAt = now;
        }

        foreach (var p in pending) Close(p, SwapStatus.Withdrawn);

        if (inPool)
        {
            shift.Status = ShiftStatus.Published;
            shift.UpdatedAt = now;
            if (pending.Count == 0 && gave.FirstOrDefault() is { } current) Close(current, SwapStatus.Withdrawn);

            // Bu vardiyayı almak isteyip onay bekleyenler boşuna beklemesin, yönetici de onaylamaya kalkmasın.
            var takers = await _db.ShiftSwaps
                .Where(s => s.ShiftId == shift.Id && s.Type == SwapType.Take && s.Status == SwapStatus.Pending)
                .ToListAsync(ct);
            foreach (var t in takers)
            {
                Close(t, SwapStatus.Rejected);
                _db.Notifications.Add(new Notification
                {
                    UserId = t.RequestedByUserId,
                    Type = NotificationType.ShiftPoolRejected,
                    Message = $"Almak istediğin {DateText.Shift(shift.StartTime, shift.EndTime)} vardiyası havuzdan geri çekildi.",
                    RelatedEntityId = shift.Id,
                    BranchId = shift.BranchId,
                    IsRead = false
                });
            }
        }

        await _db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
