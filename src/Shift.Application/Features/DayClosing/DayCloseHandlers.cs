using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.ShiftNotes;
using Shift.Domain.Entities;

namespace Shift.Application.Features.DayClosing;

// Günü kapat: hiçbir şey kapanışı engellemez, kapanış hiçbir kaydı kilitlemez. Bildirim gönderilmez.
public class DayCloseHandlers : IRequestHandler<DayCloseQuery, DayCloseDto>,
    IRequestHandler<DayCloseHistoryQuery, IReadOnlyList<DayHistoryDto>>,
    IRequestHandler<CloseDayCommand, CloseDayResult>, IRequestHandler<ReopenDayCommand>
{
    public const int PastDays = 7;
    public const int HistoryDays = 14;

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public DayCloseHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<DayCloseDto> Handle(DayCloseQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var today = BusinessTime.DayOf(BusinessTime.Now());
        if (request.Date > today || request.Date <= today.AddDays(-HistoryDays))
            throw new InvalidOperationException("Yalnız son günlerin kapanışı görülebilir.");

        var close = await _db.DayCloses.AsNoTracking().Include(d => d.ClosedByUser)
            .FirstOrDefaultAsync(d => d.BranchId == request.BranchId && d.Date == request.Date, ct);
        var items = DayItems.For(await DayItems.BuildAsync(_db, request.BranchId, request.Date, ct), me);
        ClosedDayDto? closed = null;
        if (close is not null)
        {
            var saved = DayItems.For(close.Summary, me);
            closed = new ClosedDayDto(close.Id, close.ClosedByUser?.FullName, close.ClosedAt, close.Note, close.CarriedCount,
                DayItems.OpenCount(saved), CanReopen(me, close.ClosedByUserId), saved.Select(ToDto).ToList());
        }
        return new DayCloseDto(request.Date, request.Date == today, close is null && request.Date >= today.AddDays(-PastDays),
            DayItems.OpenCount(items), closed, items.Select(ToDto).ToList());
    }

    public async Task<IReadOnlyList<DayHistoryDto>> Handle(DayCloseHistoryQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var today = BusinessTime.DayOf(BusinessTime.Now());
        var from = today.AddDays(1 - HistoryDays);
        var closes = (await _db.DayCloses.AsNoTracking().Include(d => d.ClosedByUser)
            .Where(d => d.BranchId == request.BranchId && d.Date >= from && d.Date <= today).ToListAsync(ct))
            .ToDictionary(d => d.Date);
        return Enumerable.Range(0, HistoryDays).Select(i => today.AddDays(-i)).Select(day =>
            closes.TryGetValue(day, out var d)
                ? new DayHistoryDto(day, true, d.Id, d.ClosedByUser?.FullName, d.ClosedAt, DayItems.OpenCount(DayItems.For(d.Summary, me)))
                : new DayHistoryDto(day, false, null, null, null, null)).ToList();
    }

    public async Task<CloseDayResult> Handle(CloseDayCommand request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        var today = BusinessTime.DayOf(BusinessTime.Now());
        if (request.Date > today || request.Date < today.AddDays(-PastDays))
            throw new InvalidOperationException($"Yalnız son {PastDays} gün ve bugün kapatılabilir.");
        if (!await _db.Branches.AnyAsync(b => b.Id == request.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        var existing = await _db.DayCloses.Include(d => d.ClosedByUser)
            .FirstOrDefaultAsync(d => d.BranchId == request.BranchId && d.Date == request.Date, ct);
        if (existing is not null)
            throw new InvalidOperationException($"{(request.Date == today ? "Bugün" : "Bu gün")} zaten kapatılmış "
                + $"({BusinessTime.FromUtc(existing.ClosedAt):HH:mm}, {existing.ClosedByUser?.FullName ?? "bilinmiyor"}).");

        var close = new DayClose
        {
            BranchId = request.BranchId,
            Date = request.Date,
            ClosedByUserId = me.UserId,
            ClosedAt = DateTime.UtcNow,
            Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            Summary = await DayItems.BuildAsync(_db, request.BranchId, request.Date, ct)   // taşımadan önceki hâl
        };

        // Ertesi gün; geçmiş bir gün kapatılıyorsa en az bugün (geçmişe taşımanın anlamı yok).
        var next = request.Date.AddDays(1) > today ? request.Date.AddDays(1) : today;
        if (request.CarryTasks && me.Can(Permission.Tasks))
        {
            var tasks = await DayItems.OpenTasks(_db, request.BranchId, request.Date).ToListAsync(ct);
            foreach (var t in tasks)
            {
                var due = DateOnly.FromDateTime(t.DueDate!.Value);
                t.DueDate = t.DueDate.Value.AddDays(next.DayNumber - due.DayNumber);   // saat korunur
                t.UpdatedAt = DateTime.UtcNow;
            }
            close.CarriedCount = tasks.Count;
        }
        if (close.Note is not null)
            await ShiftNoteWriter.AddAsync(_db, new ShiftNote
            {
                BranchId = request.BranchId, NoteDate = next, Content = close.Note,
                Category = NoteCategory.Handover, CreatedByUserId = me.UserId
            }, ct);

        _db.DayCloses.Add(close);
        await _db.SaveChangesAsync(ct);
        return new CloseDayResult(close.Id);
    }

    // Bırakılan devir notu silinmez.
    public async Task Handle(ReopenDayCommand request, CancellationToken ct)
    {
        _db.DayCloses.Remove(await _db.DayCloses.FirstOrDefaultAsync(d => d.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Kapanış bulunamadı."));
        await _db.SaveChangesAsync(ct);
    }

    public static bool CanReopen(AccessScope me, Guid? closedBy)
        => me.IsOwner || me.Role == RoleType.Manager || closedBy == me.UserId;

    private static DayItemDto ToDto(DayItem i) => new(i.Key, i.Count, i.Ok, i.Rows.Select(r => new DayRowDto(r.RefId, r.Text, r.Detail)).ToList(),
        i.Published, i.DraftCount, i.OpenShiftCount, i.FirstStart, i.People);
}
