using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.History;

// Bir kaydın değişiklikleri, en yenisi başta. Reddedilen kaydın geçmişi de okunur.
public record ClockHistoryQuery(Guid TimeClockId) : IRequest<IReadOnlyList<ClockChangeDto>>;

// At gerçek bir andır (UTC); saatler işletme duvar saati. ByName kişi artık yoksa boştur.
public record ClockChangeDto(TimeClockChangeKind Kind, DateTime At, string? ByName,
    DateTime? FromIn, DateTime? FromOut, DateTime? ToIn, DateTime? ToOut, string? Note);

public class ClockHistoryHandler(IShiftDbContext db) : IRequestHandler<ClockHistoryQuery, IReadOnlyList<ClockChangeDto>>
{
    public async Task<IReadOnlyList<ClockChangeDto>> Handle(ClockHistoryQuery request, CancellationToken ct)
    {
        if (!await db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]).AnyAsync(t => t.Id == request.TimeClockId, ct))
            throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");
        return await db.TimeClockChanges
            .Where(c => c.TimeClockId == request.TimeClockId)
            .OrderByDescending(c => c.CreatedAt)
            .Select(c => new ClockChangeDto(c.Kind, c.CreatedAt,
                db.Users.Where(u => u.Id == c.ByUserId).Select(u => u.FullName).FirstOrDefault(),
                c.FromIn, c.FromOut, c.ToIn, c.ToOut, c.Note))
            .ToListAsync(ct);
    }
}
