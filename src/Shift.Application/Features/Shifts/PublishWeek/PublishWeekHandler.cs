using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Shifts.PublishWeek;

public class PublishWeekHandler
    : IRequestHandler<PublishWeekCommand, PublishWeekResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public PublishWeekHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<PublishWeekResult> Handle(
        PublishWeekCommand request, CancellationToken ct)
    {
        // FK güvenliği: şube bu tenant'ta var mı? (global filter altında)
        var branchExists = await _db.Branches.AnyAsync(b => b.Id == request.BranchId, ct);
        if (!branchExists)
            throw new InvalidOperationException("Şube bulunamadı.");

        // İlgili aralıktaki DRAFT vardiyaları çek. Başlangıcı aralığa düşenler.
        // Global filter zaten tenant izolasyonunu sağlıyor.
        var draftShifts = await _db.Shifts
            .Where(s => s.BranchId == request.BranchId
                     && s.Status == ShiftStatus.Draft
                     && s.StartTime >= request.RangeStart
                     && s.StartTime < request.RangeEnd)
            .ToListAsync(ct);

        if (draftShifts.Count == 0)
            return new PublishWeekResult(0, 0);

        await LaborCompliance.RequireReasonsAsync(
            _db, _currentUser.GetUserId(), request.BranchId, draftShifts, request.LaborReason, ct);

        // ── Hepsini Published'a geçir ──
        var now = DateTime.UtcNow;
        foreach (var shift in draftShifts)
        {
            shift.Status = ShiftStatus.Published;
            shift.UpdatedAt = now;
        }

        // ── Etkilenen personeli bul (atanmış olanlar; açık vardiyalar hariç) ──
        // Bir personel haftada birden çok vardiyaya sahip olabilir → Distinct.
        // Her personele TEK özet bildirim (her vardiya için ayrı değil — spam olmasın).
        var affected = draftShifts
            .Where(s => s.UserId.HasValue)
            .GroupBy(s => s.UserId!.Value)
            .ToList();
        // RangeEnd dahil değildir: aralığın son günü bir önceki gündür.
        var week = DateText.Days(
            DateOnly.FromDateTime(request.RangeStart), DateOnly.FromDateTime(request.RangeEnd.AddTicks(-1)));

        foreach (var person in affected)
        {
            _db.Notifications.Add(new Notification
            {
                // TenantId YOK — interceptor damgalar.
                UserId = person.Key,
                Type = NotificationType.ShiftPublished,
                Message = $"{week}: {person.Count()} vardiyan yayınlandı.",
                RelatedEntityId = request.BranchId,
                BranchId = request.BranchId,
                IsRead = false
            });
        }

        // Vardiya durumları + bildirimler AYNI transaction'da → atomik.
        // Ya hepsi yayınlanır + bildirimler gider, ya hiçbiri (hata olursa rollback).
        await _db.SaveChangesAsync(ct);

        // Hesabı olmayan kişi bildirimi göremez; "haber gitti" sayısına girmez.
        var ids = affected.Select(a => a.Key).ToList();
        var unreached = await _db.Users.CountAsync(u => ids.Contains(u.Id) && !u.IsActive, ct);
        return new PublishWeekResult(draftShifts.Count, affected.Count - unreached);
    }
}