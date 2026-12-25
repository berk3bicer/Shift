using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.Update;

public class UpdateShiftHandler : IRequestHandler<UpdateShiftCommand, UpdateShiftResult>
{
    private readonly IShiftDbContext _db;
    private readonly IShiftRuleChecker _ruleChecker;

    public UpdateShiftHandler(IShiftDbContext db, IShiftRuleChecker ruleChecker)
    {
        _db = db;
        _ruleChecker = ruleChecker;
    }

    public async Task<UpdateShiftResult> Handle(UpdateShiftCommand request, CancellationToken ct)
    {
        // Hedef vardiyayı bul (global filter → sadece bu tenant'ın vardiyası gelir).
        var shift = await _db.Shifts.FirstOrDefaultAsync(s => s.Id == request.Id, ct);
        if (shift == null)
            throw new InvalidOperationException("Vardiya bulunamadı.");

        // FK güvenliği: yeni pozisyon/personel bu tenant'a ait mi?
        var positionExists = await _db.Positions.AnyAsync(p => p.Id == request.PositionId, ct);
        if (!positionExists)
            throw new InvalidOperationException("Pozisyon bulunamadı.");

        if (request.UserId.HasValue)
        {
            var userExists = await _db.Users.AnyAsync(u => u.Id == request.UserId.Value, ct);
            if (!userExists)
                throw new InvalidOperationException("Atanacak personel bulunamadı.");
        }

        // İş kuralları — KENDİNİ dışla (yoksa vardiya kendi eski haliyle çakışır/toplanır).
        var warnings = await _ruleChecker.CheckAsync(
            request.UserId, request.StartTime, request.EndTime, excludeShiftId: shift.Id, ct);

        var oldUserId = shift.UserId;
        var oldStart = shift.StartTime;
        var oldEnd = shift.EndTime;

        // Güncelle. BranchId değişmez (vardiya şubesi sabit); pozisyon/personel/saat/not güncellenir.
        shift.PositionId = request.PositionId;
        shift.UserId = request.UserId;
        shift.StartTime = request.StartTime;
        shift.EndTime = request.EndTime;
        shift.Notes = request.Notes;

        if (shift.UserId != oldUserId)
            await ShiftHandover.CloseOpenAsync(_db, shift, shift.UserId, ct);
        else if (shift.StartTime != oldStart || shift.EndTime != oldEnd)
            await ShiftHandover.CancelCoverAsync(_db, shift.Id, ct);

        // Yalnız YAYINDAKİ vardiya personeli ilgilendirir (taslak henüz görünmez).
        if (ShiftMatcher.Assigned.Contains(shift.Status))
        {
            var when = $"{shift.StartTime:dd.MM HH:mm}–{shift.EndTime:HH:mm}";
            if (oldUserId.HasValue && oldUserId != shift.UserId)
                Notifier.Add(_db, oldUserId.Value, NotificationType.ShiftCancelled,
                    $"{oldStart:dd.MM HH:mm} vardiyan başka birine verildi.", shift.Id, branchId: shift.BranchId);
            if (shift.UserId.HasValue && shift.UserId != oldUserId)
                Notifier.Add(_db, shift.UserId.Value, NotificationType.ShiftChanged,
                    $"Sana yeni bir vardiya atandı: {when}.", shift.Id, branchId: shift.BranchId);
            else if (shift.UserId.HasValue && (oldStart != shift.StartTime || oldEnd != shift.EndTime))
                Notifier.Add(_db, shift.UserId.Value, NotificationType.ShiftChanged,
                    $"Vardiyan güncellendi: {when}.", shift.Id, branchId: shift.BranchId);
        }

        await _db.SaveChangesAsync(ct);

        return new UpdateShiftResult(shift.Id, warnings);
    }
}