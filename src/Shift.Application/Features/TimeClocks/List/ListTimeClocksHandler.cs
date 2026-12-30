using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.List;

public class ListTimeClocksHandler
    : IRequestHandler<ListTimeClocksQuery, IReadOnlyList<TimeClockDto>>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ListTimeClocksHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<TimeClockDto>> Handle(
        ListTimeClocksQuery request, CancellationToken ct)
    {
        // Global filter zaten tenant izolasyonunu sağlıyor; sorgu sadece
        // bu tenant'ın kayıtlarını görür. Üstüne kullanım filtrelerini bindiriyoruz.
        var query = request.WithRejected ? _db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]) : _db.TimeClocks;

        if (request.Mine)
        {
            // Personel görünümü: yalnızca kendi kayıtlarım. Token'dan kimlik.
            var userId = _currentUser.GetUserId();
            if (userId is null)
                throw new UnauthorizedAccessException("Oturum bulunamadı.");

            query = query.Where(tc => tc.UserId == userId.Value);
        }
        else if (request.BranchId is not null)
        {
            // Yönetici görünümü: belirli şubenin tüm puantajı.
            query = query.Where(tc => tc.BranchId == request.BranchId.Value);
        }

        // Tarih aralığı (opsiyonel) — giriş anına göre filtrele.
        var waiting = ClockPending.Listed(_db);
        if (request.From is not null)
            query = query.Where(tc => tc.CheckInTime >= request.From.Value
                || (request.WithOpen && tc.RejectedAt == null && (tc.CheckOutTime == null || waiting.Contains(tc.Id))));
        if (request.PendingOnly)
            query = query.Where(tc => waiting.Contains(tc.Id));
        if (request.To is not null)
            query = query.Where(tc => tc.CheckInTime <= request.To.Value);

        var rows = await query
            .OrderByDescending(tc => tc.CheckInTime)
            .Select(tc => new
            {
                tc.Id, tc.UserId, Name = tc.User.FullName, tc.BranchId,
                tc.CheckInTime, tc.CheckOutTime, Method = tc.Method.ToString(), tc.IsLate,
                tc.ShiftId, tc.LateApproved, tc.EarlyLeaveApproved,
                tc.CorrectedAt, tc.CorrectionNote, tc.OriginalCheckInTime, tc.OriginalCheckOutTime,
                CheckOutMethod = tc.CheckOutMethod == null ? null : tc.CheckOutMethod.ToString(),
                tc.CodeUserId, CodeUserName = _db.Users.Where(u => u.Id == tc.CodeUserId).Select(u => u.FullName).FirstOrDefault(),
                tc.CheckOutCodeUserId, CheckOutCodeUserName = _db.Users.Where(u => u.Id == tc.CheckOutCodeUserId).Select(u => u.FullName).FirstOrDefault(),
                tc.CheckInPending, tc.CheckOutPending, tc.RequestNote, Rejected = tc.RejectedAt != null, tc.RejectNote,
                tc.LateLeaveFrom, tc.LateLeaveApproved, tc.LateLeaveNote,
                PaidUntil = tc.LateLeaveApproved == true ? null : tc.LateLeaveFrom
            })
            .ToListAsync(ct);

        var settings = await _db.OvertimeSettings.FirstOrDefaultAsync(ct);
        var rules = ClockPayRules.From(settings);

        // Mola kişi+günün BÜTÜN kayıtlarından hesaplanır; süzgecin dışında kalanlar da okunur ki liste
        // bordroyla aynı sonucu versin.
        var ids = rows.Select(r => r.Id).ToList();
        var others = await OtherRecordsAsync(rows.Select(r => (r.UserId, r.CheckInTime)).ToList(), ids, ct);
        var allIds = ids.Concat(others.Select(o => o.Id)).ToList();
        var breaks = (await _db.ClockBreaks.Where(b => allIds.Contains(b.TimeClockId)).ToListAsync(ct))
            .OrderBy(b => b.StartTime ?? b.RequestedAt).ToLookup(b => b.TimeClockId);

        var logged = (await _db.TimeClockChanges.Where(c => ids.Contains(c.TimeClockId))
            .Select(c => c.TimeClockId).Distinct().ToListAsync(ct)).ToHashSet();

        var shiftIds = rows.Select(r => r.ShiftId).Concat(others.Select(o => o.ShiftId)).OfType<Guid>().Distinct().ToList();
        var shifts = shiftIds.Count == 0
            ? new Dictionary<Guid, (DateTime Start, DateTime End)>()
            : (await _db.Shifts.Where(s => shiftIds.Contains(s.Id))
                .Select(s => new { s.Id, s.StartTime, s.EndTime }).ToListAsync(ct))
                .ToDictionary(s => s.Id, s => (s.StartTime, s.EndTime));

        // Mola hariç ücrete esas saatler; mola kişi+gün başına dağıtılır.
        var noBreakRules = rules with { AutoBreakAfterHours = 0m };
        (DateTime? Start, DateTime? End, (DateTime In, DateTime Out)? Paid) Net(Span r)
        {
            DateTime? sStart = null, sEnd = null;
            if (r.ShiftId is { } sid && shifts.TryGetValue(sid, out var t))
                (sStart, sEnd) = (t.Item1, t.Item2);
            (DateTime In, DateTime Out)? p = null;
            if (r.CheckOutTime is { } co && !r.Rejected) // reddedilenin süresi ve molası yok
            {
                var (pi, po, _) = PaidTime.Net(r.CheckInTime, co, sStart, sEnd, noBreakRules, r.LateApproved, r.EarlyLeaveApproved, r.PaidUntil);
                p = (pi, po);
            }
            return (sStart, sEnd, p);
        }
        var spans = rows.Select(r => new Span(r.Id, r.UserId, r.CheckInTime, r.CheckOutTime, r.ShiftId, r.LateApproved,
            r.EarlyLeaveApproved, r.PaidUntil, r.Rejected)).Concat(others).ToList();
        var net = spans.Select(Net).ToList();

        var closed = net.Select((n, i) => (n, i)).Where(t => t.n.Paid is not null).ToList();
        var dayBreaks = PaidTime.DailyBreaks(
            closed.Select(t =>
            {
                var (paidIn, paidOut) = t.n.Paid!.Value;
                var finished = breaks[spans[t.i].Id].Select(PaidTime.Deducted).OfType<(DateTime, DateTime)>();
                return (spans[t.i].UserId, paidIn, paidOut, PaidTime.RecordedMinutes(finished, paidIn, paidOut));
            }).ToList(), rules);
        var breakOf = closed.Select((t, k) => (t.i, Brk: dayBreaks[k])).ToDictionary(x => x.i, x => x.Brk);

        var items = rows.Select((r, i) =>
        {
            var (sStart, sEnd, p) = net[i]; // ilk rows.Count girdi listenin satırları
            double? worked = null, paid = null;
            var breakMin = 0;
            IReadOnlyList<PaidStep> steps = [];
            if (r.CheckOutTime is { } co && p is { } pp)
            {
                worked = (co - r.CheckInTime).TotalMinutes;
                breakMin = breakOf[i];
                paid = PaidTime.PaidMinutes(pp.In, pp.Out, breakMin);
                var recorded = PaidTime.RecordedMinutes(breaks[r.Id].Select(PaidTime.Deducted).OfType<(DateTime, DateTime)>(), pp.In, pp.Out) ?? 0;
                steps = PaidTime.Steps(r.CheckInTime, co, sStart, sEnd, noBreakRules, r.LateApproved, r.EarlyLeaveApproved, r.PaidUntil, pp, breakMin, recorded);
            }
            return new TimeClockDto(r.Id, r.UserId, r.Name, r.BranchId, r.CheckInTime,
                r.CheckOutTime, r.Method, r.IsLate, worked, sStart, sEnd,
                r.LateApproved, r.EarlyLeaveApproved, paid,
                r.CorrectedAt != null, r.CorrectionNote, r.OriginalCheckInTime, r.OriginalCheckOutTime, breakMin,
                r.CheckOutMethod, r.CodeUserId, r.CodeUserName, r.CheckOutCodeUserId, r.CheckOutCodeUserName,
                r.CheckInPending, r.CheckOutPending, r.RequestNote, r.Rejected, r.RejectNote,
                r.LateLeaveFrom, r.LateLeaveApproved, r.LateLeaveNote,
                breaks[r.Id].Select(b => new ClockBreakDto(b.Id, b.RequestedAt, b.StartTime, b.EndTime,
                    b.StartMethod.ToString(), b.EndMethod?.ToString(), b.EndPending, b.StartTime == null && b.RejectedAt == null,
                    b.RequestNote, b.RejectedAt != null, b.RejectNote, b.CorrectedAt != null, b.CorrectionNote,
                    b.BreakTypeId, b.TypeName, b.PlannedMinutes, b.Deduction,
                    // Bu molanın kendisinden düşen: ücrete esas aralıkla kesişimi (kayıt açıkken ya da reddedilmişken 0).
                    b.RejectedAt == null && p is { } paidRange && PaidTime.Deducted(b) is { } cut
                        ? PaidTime.RecordedMinutes([cut], paidRange.In, paidRange.Out) ?? 0 : 0)).ToList(),
                logged.Contains(r.Id), steps);
        }).ToList();

        return items;
    }

    // Ücrete esas süreyi hesaplamaya yeten alanlar.
    private sealed record Span(Guid Id, Guid UserId, DateTime CheckInTime, DateTime? CheckOutTime, Guid? ShiftId,
        bool LateApproved, bool EarlyLeaveApproved, DateTime? PaidUntil, bool Rejected);

    // Listedeki kişilerin aynı günlerdeki, listeye girmeyen kapalı kayıtları.
    private async Task<List<Span>> OtherRecordsAsync(
        List<(Guid UserId, DateTime CheckInTime)> rows, List<Guid> listed, CancellationToken ct)
    {
        if (rows.Count == 0) return [];
        var users = rows.Select(r => r.UserId).Distinct().ToList();
        var days = rows.Select(r => (r.UserId, r.CheckInTime.Date)).ToHashSet();
        var from = days.Min(d => d.Date);
        var to = days.Max(d => d.Date).AddDays(1);
        var found = await _db.TimeClocks
            .Where(t => users.Contains(t.UserId) && t.CheckOutTime != null && t.CheckInTime >= from && t.CheckInTime < to
                     && !listed.Contains(t.Id))
            .Select(t => new Span(t.Id, t.UserId, t.CheckInTime, t.CheckOutTime, t.ShiftId, t.LateApproved,
                t.EarlyLeaveApproved, t.LateLeaveApproved == true ? null : t.LateLeaveFrom, false))
            .ToListAsync(ct);
        return found.Where(f => days.Contains((f.UserId, f.CheckInTime.Date))).ToList();
    }
}
