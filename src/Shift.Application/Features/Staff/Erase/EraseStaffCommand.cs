using System.Linq.Expressions;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Services;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Erase;

// Ayrılan (ya da daveti hiç kabul etmemiş) kişinin bilgilerini siler; geri alınamaz.
// Kimliği, izinleri, müsaitliği, belgeleri, eğitimi ve yorumları gider. Çalıştığı saatler, bordro ve bahşiş
// satırları işletmenin kaydıdır: "Silinen kişi" adıyla durur, toplamlar değişmez. Hiç kaydı yoksa satırı da silinir.
public record EraseStaffCommand(Guid UserId) : IRequest;

public class EraseStaffHandler : IRequestHandler<EraseStaffCommand>
{
    public const string ErasedName = "Silinen kişi";

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public EraseStaffHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(EraseStaffCommand request, CancellationToken ct)
    {
        // İşletme filtresi otomatik: başka işletmenin kişisi "bulunamadı"dır.
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == request.UserId && u.ErasedAt == null, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        // İki adım: önce pasifleştir, sonra sil. Kendini ve son sahibi silmek de böylece olanaksızdır.
        if (user.IsActive)
            throw new InvalidOperationException("Önce kişiyi pasifleştir, sonra bilgilerini sil.");

        var id = user.Id;
        var name = user.FullName;
        var me = _currentUser.GetUserId();
        user.FullName = ErasedName; // aşağıda karşı tarafa giden "takasın iptal oldu" bildirimi adı taşımasın
        await StaffRelease.RunAsync(_db, user, me, ct);

        await RemoveAsync(_db.Availabilities, x => x.UserId == id, ct);
        await RemoveAsync(_db.TimeOffRequests, x => x.UserId == id, ct);
        await RemoveAsync(_db.StaffDocuments, x => x.UserId == id, ct);
        await RemoveAsync(_db.TrainingProgresses, x => x.UserId == id, ct);
        await RemoveAsync(_db.ShiftPulses, x => x.UserId == id, ct);
        await RemoveAsync(_db.ShiftThanks, x => x.ToUserId == id, ct);
        await RemoveAsync(_db.ShiftNoteReads, x => x.UserId == id, ct);
        await RemoveAsync(_db.CoverOffers, x => x.UserId == id, ct);
        await RemoveAsync(_db.Feedbacks, x => x.UserId == id, ct);
        await RemoveAsync(_db.ConsentRecords, x => x.UserId == id, ct);
        await RemoveAsync(_db.PushSubscriptions, x => x.UserId == id, ct);
        await RemoveAsync(_db.RefreshTokens, x => x.UserId == id, ct);
        await RemoveAsync(_db.OneTimeTokens, x => x.UserId == id, ct);
        // Kendi bildirimleri ve başkalarının kutusunda adı geçenler.
        await RemoveAsync(_db.Notifications, x => x.UserId == id || x.Message.Contains(name), ct);

        foreach (var c in await Clocks(id).Where(c => c.CorrectionNote != null || c.RequestNote != null || c.RejectNote != null || c.LateLeaveNote != null).ToListAsync(ct))
            c.CorrectionNote = c.RequestNote = c.RejectNote = c.LateLeaveNote = null;
        foreach (var t in await _db.ShiftTrades.Where(t => t.RequesterUserId == id && t.Note != null).ToListAsync(ct)) t.Note = null;
        foreach (var c in await _db.CoverRequests.Where(c => c.FromUserId == id && c.Note != null).ToListAsync(ct)) c.Note = null;
        foreach (var t in await _db.Tasks.Where(t => t.ReplyByUserId == id).ToListAsync(ct)) (t.Reply, t.ReplyByUserId) = (null, null);
        foreach (var r in await _db.ChecklistRuns.Include(r => r.Items).Where(r => r.Items.Any(i => i.CommentByUserId == id)).ToListAsync(ct))
            foreach (var i in r.Items.Where(i => i.CommentByUserId == id)) (i.Comment, i.CommentByUserId) = (null, null);
        foreach (var i in await _db.ScheduleTemplateItems.Where(i => i.UserId == id).ToListAsync(ct)) i.UserId = null;

        if (await HasHistoryAsync(id, ct))
        {
            user.Email = $"silindi-{id:N}@silindi.invalid"; // e-posta benzersizdir; eski adresi yeniden davet edilebilir
            user.PasswordHash = string.Empty;
            user.PhoneNumber = null;
            user.EmailVerifiedAt = null;
            user.UpdatedAt = user.ErasedAt = DateTime.UtcNow;
        }
        else
        {
            await RemoveAsync(_db.UserRoles, x => x.UserId == id, ct);
            await RemoveAsync(_db.UserBranches, x => x.UserId == id, ct);
            _db.Users.Remove(user);
        }

        _db.DeletionRecords.Add(new DeletionRecord { Kind = DeletionKind.Person, TenantId = user.TenantId, PersonId = id, ByUserId = me });
        await _db.SaveChangesAsync(ct);
    }

    // İşletmenin saklayacağı bir kayıtta (vardiya, saat, bordro, bahşiş, karar) izi var mı?
    private async Task<bool> HasHistoryAsync(Guid id, CancellationToken ct)
    {
        var now = BusinessTime.Now();
        return await Clocks(id).AnyAsync(ct)
            || await _db.Shifts.AnyAsync(x => x.UserId == id && x.StartTime <= now, ct) // sonrakiler az önce açığa çıktı
            || await _db.OvertimeRecords.AnyAsync(x => x.UserId == id || x.LockedByUserId == id || x.UnlockedByUserId == id, ct)
            || await _db.TipShares.AnyAsync(x => x.UserId == id, ct)
            || await _db.ShiftSwaps.AnyAsync(x => x.RequestedByUserId == id, ct)
            || await _db.TimeOffRequests.AnyAsync(x => x.DecidedByUserId == id, ct)
            || await _db.LaborRuleReasons.AnyAsync(x => x.UserId == id || x.CreatedByUserId == id, ct);
    }

    // Reddedilen girişler dahil: satır kişiye bağlıdır, süzgeç gizlerse kişi silinirken takılırdı.
    private IQueryable<TimeClock> Clocks(Guid id)
        => _db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]).Where(c => c.UserId == id);

    private static async Task RemoveAsync<T>(DbSet<T> set, Expression<Func<T, bool>> where, CancellationToken ct) where T : class
        => set.RemoveRange(await set.Where(where).ToListAsync(ct));
}
