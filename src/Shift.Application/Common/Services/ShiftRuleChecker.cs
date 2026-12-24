using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Services;

// Vardiya iş kurallarının tek kaynağı. Create ve Update bunu kullanır.
// Tüm sorgular global query filter altında → otomatik tenant izolasyonu.
public class ShiftRuleChecker : IShiftRuleChecker
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider? _currentUser;

    public ShiftRuleChecker(IShiftDbContext db, ICurrentUserProvider? currentUser = null)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<string>> CheckAsync(
        Guid? userId,
        DateTime startTime,
        DateTime endTime,
        Guid? excludeShiftId,
        CancellationToken ct)
    {
        var warnings = new List<string>();

        // ── İş kuralı kontrolleri yalnızca personel ATANMIŞSA çalışır ──
        // Açık vardiyanın (UserId=null) sahibi yok → çakışma/limit hesabı tanımsız.
        if (!userId.HasValue)
            return warnings;

        var uid = userId.Value;

        // ── Çakışma kontrolü (HARD BLOCK) ──
        // Aynı personel aynı anda iki yerde olamaz → fiziksel imkânsızlık.
        // Kesişim kuralı: mevcut.Start < yeni.End && mevcut.End > yeni.Start.
        // Sırt sırta vardiyalar (13:00 biten + 13:00 başlayan) TAKILMAZ → meşru.
        // excludeShiftId: Update'te vardiyanın kendisi bu kontrole girmemeli.
        var hasConflict = await _db.Shifts.AnyAsync(s =>
            s.UserId == uid
            && (excludeShiftId == null || s.Id != excludeShiftId)
            && s.StartTime < endTime
            && s.EndTime > startTime, ct);

        if (hasConflict)
            // Havuzdan alan ya da çağrıyı kabul eden kişi kendi vardiyasıyla çakışır: ona "sen" denir.
            throw new InvalidOperationException(_currentUser?.GetUserId() == uid
                ? "Bu saatlerde zaten bir vardiyan var."
                : "Bu kişinin bu saatlerde zaten bir vardiyası var.");

        // ── İş Kanunu sınırları (UYARI) ──
        // Kurallar LaborRules'ta, çizelge ve yayınlama ile ortak. Yalnız sıkı denetimde her kayıtta
        // uyarılır; varsayılan modda çizelgedeki "Kanun denetimi" satırı yeter.
        var candidate = new PlannedShift(excludeShiftId ?? Guid.NewGuid(), startTime, endTime);
        warnings.AddRange((await LaborCompliance.ForAssignmentAsync(_db, uid, [candidate], null, ct))
            .Where(i => i.NeedsReason).Select(i => i.Message));

        // ── Müsaitlik kontrolü (UYARI) ──
        // Yalnız onaylı kayıtlar sayılır; onay bekleyen talep henüz müsaitliğe yazılmamıştır.
        // Engellemiyoruz: yönetici acil durumda yine de atayabilmeli (7shifts modeli).
        var unavailabilities = await _db.Availabilities
            .Where(a => a.UserId == uid && a.Status == AvailabilityStatus.Approved)
            .ToListAsync(ct);

        foreach (var ua in unavailabilities.Where(a => a.Blocks(startTime, endTime)))
        {
            var reasonText = string.IsNullOrWhiteSpace(ua.Reason) ? "" : $" (sebep: {ua.Reason})";
            warnings.Add(
                $"Personel bu saatte müsait değil: {ua.StartTime:HH\\:mm}–{ua.EndTime:HH\\:mm}{reasonText}.");
        }

        // Vardiyanın değdiği takvim günleri. Gece yarısını aşan vardiya iki güne değer;
        // tam 00:00'da biten vardiya ertesi güne değmez.
        var firstDay = DateOnly.FromDateTime(startTime);
        var lastDay = DateOnly.FromDateTime(endTime.AddTicks(-1));

        // ── Onaylı izin kontrolü (UYARI) ──
        // Vardiyanın değdiği günlerden biri ONAYLI (Approved) izne denk geliyor mu?
        // Sadece Approved'a bakarız: Pending henüz taahhüt değil, Rejected geçersiz.
        // Engellemiyoruz — yönetici override edebilir (7shifts modeli).
        var approvedLeaves = await _db.TimeOffRequests
            .Where(t => t.UserId == uid
                     && t.Status == TimeOffStatus.Approved
                     && t.StartDate <= lastDay
                     && t.EndDate >= firstDay)
            .Select(t => new { t.StartDate, t.EndDate })
            .ToListAsync(ct);

        foreach (var leave in approvedLeaves)
        {
            warnings.Add(
                $"Personel bu tarihte onaylı izinde: {leave.StartDate:dd.MM.yyyy}–{leave.EndDate:dd.MM.yyyy}.");
        }

        return warnings;
    }
}