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
        if (request.From is not null)
            query = query.Where(tc => tc.CheckInTime >= request.From.Value
                || (request.WithOpen && tc.RejectedAt == null && (tc.CheckOutTime == null || tc.CheckInPending || tc.CheckOutPending
                    || (tc.LateLeaveFrom != null && tc.LateLeaveApproved == null))));
        if (request.PendingOnly)
            query = query.Where(tc => tc.CheckInPending || tc.CheckOutPending || (tc.LateLeaveFrom != null && tc.LateLeaveApproved == null));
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

        var shiftIds = rows.Where(r => r.ShiftId != null).Select(r => r.ShiftId!.Value).Distinct().ToList();
        var shifts = shiftIds.Count == 0
            ? new Dictionary<Guid, (DateTime Start, DateTime End)>()
            : (await _db.Shifts.Where(s => shiftIds.Contains(s.Id))
                .Select(s => new { s.Id, s.StartTime, s.EndTime }).ToListAsync(ct))
                .ToDictionary(s => s.Id, s => (s.StartTime, s.EndTime));

        // Mola hariç ücrete esas saatler; mola kişi+gün başına bir kez dağıtılır (aynı gün 2 kayıt = tek mola).
        var noBreakRules = rules with { AutoBreakAfterHours = 0m };
        var net = rows.Select(r =>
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
        }).ToList();

        var closedIdx = net.Select((n, i) => (n, i)).Where(t => t.n.p is not null).ToList();
        var dayBreaks = PaidTime.DailyBreaks(
            closedIdx.Select(t => (rows[t.i].UserId, t.n.p!.Value.In, t.n.p!.Value.Out)).ToList(), rules);
        var breakOf = closedIdx.Select((t, k) => (t.i, Brk: dayBreaks[k])).ToDictionary(x => x.i, x => x.Brk);

        var items = rows.Select((r, i) =>
        {
            var (sStart, sEnd, p) = net[i];
            double? worked = null, paid = null;
            var breakMin = 0;
            if (r.CheckOutTime is { } co && p is { } pp)
            {
                worked = (co - r.CheckInTime).TotalMinutes;
                breakMin = breakOf[i];
                paid = PaidTime.PaidMinutes(pp.In, pp.Out, breakMin);
            }
            return new TimeClockDto(r.Id, r.UserId, r.Name, r.BranchId, r.CheckInTime,
                r.CheckOutTime, r.Method, r.IsLate, worked, sStart, sEnd,
                r.LateApproved, r.EarlyLeaveApproved, paid,
                r.CorrectedAt != null, r.CorrectionNote, r.OriginalCheckInTime, r.OriginalCheckOutTime, breakMin,
                r.CheckOutMethod, r.CodeUserId, r.CodeUserName, r.CheckOutCodeUserId, r.CheckOutCodeUserName,
                r.CheckInPending, r.CheckOutPending, r.RequestNote, r.Rejected, r.RejectNote,
                r.LateLeaveFrom, r.LateLeaveApproved, r.LateLeaveNote);
        }).ToList();

        return items;
    }
}