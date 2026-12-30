using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;
using Entities = Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftPool.Give;

public class GiveShiftHandler : IRequestHandler<GiveShiftCommand, ShiftSwapDto>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public GiveShiftHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<ShiftSwapDto> Handle(GiveShiftCommand request, CancellationToken ct)
    {
        var userId = _currentUser.GetUserId();
        if (userId is null)
            throw new UnauthorizedAccessException("Oturum bulunamadı.");

        var shift = await _db.Shifts.FirstOrDefaultAsync(s => s.Id == request.ShiftId, ct);
        if (shift is null)
            throw new InvalidOperationException("Vardiya bulunamadı.");

        // Sahiplik kontrolü — başkasının vardiyasını sunamaz (IDOR/yetki, 403).
        if (shift.UserId != userId.Value)
            throw new ForbiddenAccessException("Yalnızca kendi vardiyanı havuza sunabilirsin.");

        // ── STATE MACHINE ──
        // Yalnızca yayınlanmış bir vardiya sunulabilir (Draft henüz personele
        // görünmüyor; zaten UpForGrabs/Filled olan tekrar sunulamaz).
        if (shift.Status != ShiftStatus.Published)
            throw new InvalidOperationException(
                $"Bu vardiya sunulamaz (durum: {shift.Status}). Yalnızca yayınlanmış vardiyalar havuza sunulabilir.");

        if (shift.StartTime <= BusinessTime.Now())
            throw new InvalidOperationException("Bu vardiya başlamış ya da geçmiş, havuza sunulamaz.");

        var settings = await _db.ShiftPoolSettings.FirstOrDefaultAsync(ct) ?? new Entities.ShiftPoolSettings();
        if (settings.ApprovalMode == PoolApprovalMode.Closed)
            throw new ForbiddenAccessException("Vardiya havuzu bu işletmede kapalı.");

        // Onay modunda vardiya yayında kalır; aynı vardiya ikinci kez onaya düşmesin.
        if (await _db.ShiftSwaps.AnyAsync(s => s.ShiftId == shift.Id && s.RequestedByUserId == userId.Value
                && s.Type == SwapType.Give && s.Status == SwapStatus.Pending, ct))
            throw new InvalidOperationException("Bu vardiyayı zaten sundun; yöneticinin onayı bekleniyor.");

        var note = request.Note?.Trim();
        var swap = new ShiftSwap
        {
            Note = note,
            ShiftId = shift.Id,
            RequestedByUserId = userId.Value,
            TargetUserId = null,
            Type = SwapType.Give,
            Status = settings.ApprovalMode == PoolApprovalMode.Open
                ? SwapStatus.Approved
                : SwapStatus.Pending
        };
        _db.ShiftSwaps.Add(swap);
        var requester = await _db.Users.FirstAsync(u => u.Id == userId.Value, ct);
        var when = DateText.Shift(shift.StartTime, shift.EndTime);

        if (settings.ApprovalMode == PoolApprovalMode.Open)
        {
            // Açık modda anında havuza düşer — uygun personele bildirim.
            shift.Status = ShiftStatus.UpForGrabs;
            shift.UpdatedAt = DateTime.UtcNow;

            await ShiftPoolNotifications.NotifyEligibleStaffAsync(
                _db, shift.BranchId, shift.PositionId, userId.Value, shift.StartTime,
                NotificationType.ShiftUpForGrabs, $"{when}. İstersen alabilirsin.",
                shift.Id, ct);
            // Onay beklenmese de yönetici haberdar olsun; açıklama yalnız ona gider.
            await Notifier.AddToManagersAsync(
                _db, shift.BranchId, userId.Value, Permission.ShiftRequests, NotificationType.ShiftOffered,
                $"{requester.FullName} {when} vardiyasını havuza bıraktı: {note}", shift.Id, ct);
        }
        else
        {
            // ── SABİTLENMİŞ ÜRÜN KARARI ──
            // ApprovalRequired modunda Shift DEĞİŞMEZ, Published kalır — onay
            // yalnızca havuza düşmeyi tetikler. Yöneticiye onay bildirimi.
            await Notifier.AddToApproversAsync(
                _db, shift.BranchId, [userId.Value],
                Permission.ShiftRequests, NotificationType.ShiftPoolActionRequested,
                $"{requester.FullName} {when} vardiyasını bırakmak istiyor: {note}",
                swap.Id, ct);
        }

        await _db.SaveChangesAsync(ct);

        return new ShiftSwapDto(
            swap.Id, swap.ShiftId, swap.RequestedByUserId, requester.FullName,
            (int)swap.Type, (int)swap.Status, (int)shift.Status, swap.CreatedAt);
    }
}
