using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;
using Entities = Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool.Take;

public class TakeShiftHandler : IRequestHandler<TakeShiftCommand, ShiftSwapDto>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;
    private readonly IShiftRuleChecker _ruleChecker;

    public TakeShiftHandler(IShiftDbContext db, ICurrentUserProvider currentUser, IShiftRuleChecker ruleChecker)
    {
        _db = db;
        _currentUser = currentUser;
        _ruleChecker = ruleChecker;
    }

    public async Task<ShiftSwapDto> Handle(TakeShiftCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId();
        if (userId is null)
            throw new UnauthorizedAccessException("Oturum bulunamadı.");

        var shift = await _db.Shifts.FirstOrDefaultAsync(s => s.Id == request.ShiftId, ct);
        if (shift is null)
            throw new InvalidOperationException("Vardiya bulunamadı.");

        // ── STATE MACHINE ──
        // Kapılabilir iki durum: açık (UserId=null + Published, hiç sunulmamış)
        // veya sunulmuş (UpForGrabs, sahibi Give etti).
        var isOpenShift = shift.UserId is null && shift.Status == ShiftStatus.Published;
        var isUpForGrabs = shift.Status == ShiftStatus.UpForGrabs;
        if (!isOpenShift && !isUpForGrabs)
            // En sık neden: sen bakarken biri aldı ya da sahibi geri çekti.
            throw new InvalidOperationException("Bu vardiya artık havuzda değil.");
        if (shift.EndTime <= BusinessTime.Now())
            throw new InvalidOperationException("Bu vardiya bitmiş, artık alınamaz.");

        // Rol bazlı görünürlük: yalnızca kendi pozisyonundaki vardiyayı kapabilir (403).
        var caller = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId.Value, ct);
        if (caller is null || caller.PositionId != shift.PositionId)
            throw new ForbiddenAccessException("Bu vardiya senin pozisyonunda değil.");

        var settings = await _db.ShiftPoolSettings.FirstOrDefaultAsync(ct) ?? new Entities.ShiftPoolSettings();
        if (settings.ApprovalMode == PoolApprovalMode.Closed)
            throw new ForbiddenAccessException("Vardiya havuzu bu işletmede kapalı.");

        // ── İş Kanunu: çakışma hard-block (throw → global handler 400'e çevirir) ──
        // excludeShiftId: null — bu vardiya henüz taker'a ait değil, kendi
        // takviminde hariç tutulacak bir kayıt yok.
        await _ruleChecker.CheckAsync(userId.Value, shift.StartTime, shift.EndTime, excludeShiftId: null, ct);
        if (await PersonAvailability.OnLeaveAsync(_db, userId.Value, shift.StartTime, shift.EndTime, ct))
            throw new InvalidOperationException("Bu tarihte onaylı iznin var, vardiya alamazsın.");
        if (await _db.ShiftSwaps.AnyAsync(s => s.ShiftId == shift.Id && s.RequestedByUserId == userId.Value
                && s.Type == SwapType.Take && s.Status == SwapStatus.Pending, ct))
            throw new InvalidOperationException("Bu vardiyayı zaten istedin; yöneticinin onayı bekleniyor.");

        // Sıkı denetimde kanun sınırını aşan alım, onaysız modda bile yöneticiye düşer.
        // Kişinin müsait değilim dediği saatler de öyle: engellemeyiz, yönetici görüp karar verir.
        var laborIssues = await Common.Services.LaborCompliance.ForAssignmentAsync(_db, userId.Value,
            [new Common.Services.PlannedShift(shift.Id, shift.StartTime, shift.EndTime)], null, ct);
        var autoApprove = settings.ApprovalMode == PoolApprovalMode.Open && !laborIssues.Any(i => i.NeedsReason)
            && !await PersonAvailability.UnavailableAsync(_db, userId.Value, shift.StartTime, shift.EndTime, ct);

        var swap = new ShiftSwap
        {
            ShiftId = shift.Id,
            RequestedByUserId = userId.Value,
            TargetUserId = null,
            Type = SwapType.Take,
            Status = autoApprove
                ? SwapStatus.Approved
                : SwapStatus.Pending
        };
        // Bu vardiyayı bekleyen başkaları varsa talepleri kapanır, haberleri olur (yeni kayıt henüz eklenmeden).
        if (autoApprove) await ShiftHandover.CloseOpenAsync(_db, shift, userId.Value, ct);
        _db.ShiftSwaps.Add(swap);
        var when = DateText.Shift(shift.StartTime, shift.EndTime);

        if (autoApprove)
        {
            shift.UserId = userId.Value;
            shift.Status = ShiftStatus.Filled;
            shift.UpdatedAt = DateTime.UtcNow;

            await Notifier.AddToManagersAsync(
                _db, shift.BranchId, userId.Value, Permission.ShiftRequests,
                NotificationType.ShiftTaken, $"{caller.FullName} {when} vardiyasını havuzdan aldı.",
                shift.Id, ct);
        }
        else
        {
            // ApprovalRequired: Shift DEĞİŞMEZ, yönetici onaylayana kadar eski sahibinde/açık kalır.
            await Notifier.AddToApproversAsync(
                _db, [shift.BranchId], [userId.Value],
                Permission.ShiftRequests, NotificationType.ShiftPoolActionRequested,
                $"{caller.FullName} {when} vardiyasını almak istiyor.",
                swap.Id, ct);
        }

        await _db.SaveChangesAsync(ct);

        return new ShiftSwapDto(
            swap.Id, swap.ShiftId, swap.RequestedByUserId, caller.FullName,
            (int)swap.Type, (int)swap.Status, (int)shift.Status, swap.CreatedAt);
    }
}
