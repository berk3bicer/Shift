using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.TimeClocks;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.Summary;

// Gün özeti: kimse yazmadan çizelge, puantaj, liste ve görev kayıtlarından çıkar. Ücret bilgisi içermez.
public record DaySummaryQuery(Guid BranchId, DateOnly Date) : IRequest<DaySummaryDto>;

public record DaySummaryDto(
    int ShiftCount, int OpenShiftCount, double PlannedHours,
    bool HasClock,             // o gün giriş kaydı var mı (saat satırları buna bağlı); "gelmedi" kuralı ClockUsage'da
    double WorkedHours, int InsideCount,
    IReadOnlyList<LateDto> Late, IReadOnlyList<string> NotClockedIn, IReadOnlyList<string> NotClockedOut,
    IReadOnlyList<string> BrokenClocks,   // saatleri inandırıcı değil, puantajda düzeltilmeli; toplama girmez
    int ChecklistDone, int ChecklistTotal, IReadOnlyList<string> UnfinishedChecklists,
    int OutReadings, int UncorrectedReadings, int TasksDone);

public record LateDto(string Name, int Minutes);

public class DaySummaryHandler : IRequestHandler<DaySummaryQuery, DaySummaryDto>
{
    // Otomatik hatırlatmalarla aynı pay: bu süre dolmadan kimse eksik görünmez.
    private const int NoShowAfterMinutes = 15, ForgotOutAfterMinutes = 30;

    private const int MaxShiftHours = 16;   // unutulup günler sonra kapatılan çıkış toplam saati bozmasın

    private readonly IShiftDbContext _db;

    public DaySummaryHandler(IShiftDbContext db) => _db = db;

    public async Task<DaySummaryDto> Handle(DaySummaryQuery request, CancellationToken ct)
    {
        var now = BusinessTime.Now();
        var from = request.Date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(1);

        var shifts = await _db.Shifts
            .Where(s => s.BranchId == request.BranchId && s.StartTime >= from && s.StartTime < to && s.Status != ShiftStatus.Draft)
            .OrderBy(s => s.StartTime)
            .Select(s => new { s.Id, s.UserId, Name = s.User != null ? s.User.FullName : "", s.StartTime, s.EndTime }).ToListAsync(ct);
        var mine = shifts.Where(s => s.UserId is not null).ToList();
        var shiftIds = mine.Select(s => s.Id).ToList();

        // Vardiyaya bağlı giriş o vardiyanın gününe sayılır (gece yarısını geçse de); bağsız giriş kendi gününe.
        var clocks = (await _db.TimeClocks
            .Where(t => t.BranchId == request.BranchId && t.CheckInTime >= from.AddHours(-12) && t.CheckInTime < to.AddHours(12))
            .OrderBy(t => t.CheckInTime)
            .Select(t => new
            {
                t.UserId, Name = t.User.FullName, t.CheckInTime, t.CheckOutTime, t.ShiftId, t.IsLate, t.LateApproved,
                ShiftStart = _db.Shifts.Where(s => s.Id == t.ShiftId).Select(s => (DateTime?)s.StartTime).FirstOrDefault()
            })
            .ToListAsync(ct))
            .Where(t => (t.ShiftStart ?? t.CheckInTime) is var at && at >= from && at < to)
            .ToList();

        var onLeave = (await _db.TimeOffRequests
            .Where(r => r.Status == TimeOffStatus.Approved && r.StartDate <= request.Date && r.EndDate >= request.Date)
            .Select(r => r.UserId).ToListAsync(ct)).ToHashSet();

        var late = clocks.Where(t => t.IsLate && !t.LateApproved)
            .Select(t => (t.Name, Shift: mine.FirstOrDefault(s => s.Id == t.ShiftId), t.CheckInTime))
            .Where(t => t.Shift is not null)
            .Select(t => new LateDto(t.Name, (int)(t.CheckInTime - t.Shift!.StartTime).TotalMinutes)).ToList();
        var missing = !await ClockUsage.UsedAsync(_db, request.BranchId, request.Date, ct) ? [] : mine
            .Where(s => s.StartTime <= now.AddMinutes(-NoShowAfterMinutes) && !onLeave.Contains(s.UserId!.Value)
                     && !clocks.Any(t => t.UserId == s.UserId && (t.ShiftId == s.Id || t.CheckInTime >= s.StartTime.AddHours(-2) && t.CheckInTime < s.EndTime)))
            .Select(s => s.Name).Distinct().ToList();
        var inside = clocks.Where(t => t.CheckOutTime is null).ToList();
        var forgot = inside.Where(t => (mine.FirstOrDefault(s => s.Id == t.ShiftId)?.EndTime ?? to) <= now.AddMinutes(-ForgotOutAfterMinutes)).ToList();

        var closed = clocks.Where(t => t.CheckOutTime is not null)
            .Select(t => (t.Name, Hours: (t.CheckOutTime!.Value - t.CheckInTime).TotalHours)).ToList();

        var runs = await _db.ChecklistRuns.Where(r => r.BranchId == request.BranchId && r.RunDate == request.Date)
            .Select(r => new { r.Id, r.ChecklistName, r.CompletedAt }).ToListAsync(ct);
        var runIds = runs.Select(r => r.Id).ToList();
        var readings = await _db.ChecklistReadings.Where(r => r.IsOut && runIds.Contains(r.ChecklistRunItem.ChecklistRunId))
            .Select(r => r.Correction).ToListAsync(ct);

        // Görevin bitişi gerçek andır (UTC); işletmenin gününe göre sayılır.
        var done = (await _db.Tasks.Where(t => t.BranchId == request.BranchId && t.Status == TaskItemStatus.Done
                && t.CompletedAt >= from.AddDays(-1) && t.CompletedAt < to.AddDays(1)).Select(t => t.CompletedAt!.Value).ToListAsync(ct))
            .Count(at => DateOnly.FromDateTime(BusinessTime.FromUtc(at)) == request.Date);

        return new DaySummaryDto(
            mine.Count, shifts.Count - mine.Count, Math.Round(mine.Sum(s => (s.EndTime - s.StartTime).TotalHours), 1),
            clocks.Count > 0,
            Math.Round(closed.Where(c => c.Hours <= MaxShiftHours).Sum(c => c.Hours), 1),
            inside.Count - forgot.Count,
            late, missing, forgot.Select(t => t.Name).Distinct().ToList(),
            closed.Where(c => c.Hours > MaxShiftHours).Select(c => c.Name).Distinct().ToList(),
            runs.Count(r => r.CompletedAt is not null), runs.Count,
            runs.Where(r => r.CompletedAt is null).Select(r => r.ChecklistName).ToList(),
            readings.Count, readings.Count(c => c is null), done);
    }
}
