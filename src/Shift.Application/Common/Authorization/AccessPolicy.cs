using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Announcements.Get;
using Shift.Application.Features.Announcements.List;
using Shift.Application.Features.Announcements.Mine;
using Shift.Application.Features.Attachments.Confirm;
using Shift.Application.Features.Attachments.List;
using Shift.Application.Features.Attachments.UploadUrl;
using Shift.Application.Features.Auth.AcceptInvite;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.Login;
using Shift.Application.Features.Auth.Logout;
using Shift.Application.Features.Auth.Refresh;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Auth.ResendVerification;
using Shift.Application.Features.Auth.ResetPassword;
using Shift.Application.Features.Auth.VerifyEmail;
using Shift.Application.Features.Availabilities.Create;
using Shift.Application.Features.Availabilities.Decide;
using Shift.Application.Features.Availabilities.Delete;
using Shift.Application.Features.Availabilities.List;
using Shift.Application.Features.Availabilities.Mine;
using Shift.Application.Features.Availabilities.Pending;
using Shift.Application.Features.Availabilities.Request;
using Shift.Application.Features.Availabilities.Withdraw;
using Shift.Application.Features.Branches.Create;
using Shift.Application.Features.Branches.List;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Checklists.Delete;
using Shift.Application.Features.Checklists.List;
using Shift.Application.Features.Checklists.Update;
using Shift.Application.Features.Feedbacks;
using Shift.Application.Features.Notifications.List;
using Shift.Application.Features.Notifications.MarkRead;
using Shift.Application.Features.Overtime.Approvals;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Records.Export;
using Shift.Application.Features.Overtime.Records.Get;
using Shift.Application.Features.Overtime.Records.List;
using Shift.Application.Features.Overtime.Summary;
using Shift.Application.Features.Overtime.Unlock;
using Shift.Application.Features.OvertimeSettings.Get;
using Shift.Application.Features.OvertimeSettings.Update;
using Shift.Application.Features.Positions.Create;
using Shift.Application.Features.Positions.List;
using Shift.Application.Features.Positions.Update;
using Shift.Application.Features.Push;
using Shift.Application.Features.ShiftNotes.Create;
using Shift.Application.Features.ShiftNotes.Delete;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftPool.Decide;
using Shift.Application.Features.ShiftPool.Give;
using Shift.Application.Features.ShiftPool.List;
using Shift.Application.Features.ShiftPool.Mine;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.ShiftPool.Withdraw;
using Shift.Application.Features.ShiftPoolSettings.Get;
using Shift.Application.Features.ShiftPoolSettings.Update;
using Shift.Application.Features.ShiftTrades;
using Shift.Application.Features.Shifts.CopyWeek;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Shifts.Mine;
using Shift.Application.Features.Shifts.PublishShift;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.Staff.ChangePosition;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Application.Features.Staff.SetRate;
using Shift.Application.Features.Staff.UpdateAccess;
using Shift.Application.Features.Subscription;
using Shift.Application.Features.Tasks.Create;
using Shift.Application.Features.Tasks.Delete;
using Shift.Application.Features.Tasks.List;
using Shift.Application.Features.Tasks.Mine;
using Shift.Application.Features.Tasks.Move;
using Shift.Application.Features.Tasks.Update;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Qr;
using Shift.Application.Features.TimeClocks.Scan;
using Shift.Application.Features.TimeOff.Create;
using Shift.Application.Features.TimeOff.Decide;
using Shift.Application.Features.TimeOff.List;
using Shift.Application.Features.TimeOff.Mine;
using Shift.Application.Features.TimeOff.Pending;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Authorization;

// YETKİ TABLOSU (spec 3): her isteğin "en az hangi rol + hangi şube/kişi" kuralı TEK yerde.
// Tabloda olmayan istek reddedilir; yeni bir istek ekleyen buraya kuralını da yazar
// (AccessPolicyTests bütün istekleri tarar).
// Kayıt bulunamazsa burada sessiz geçilir, "bulunamadı" mesajını handler verir.
public class AccessPolicy
{
    private const RoleType Owner = RoleType.Owner;
    private const RoleType Manager = RoleType.Manager;
    private const RoleType Assistant = RoleType.AssistantManager;
    private const RoleType Staff = RoleType.Staff;

    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public AccessPolicy(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task CheckAsync(object request, CancellationToken ct)
    {
        // Oturumsuz uçlar.
        if (request is RegisterCommand or LoginCommand or RefreshCommand or LogoutCommand
            or AcceptInviteCommand or ForgotPasswordCommand or ResetPasswordCommand
            or VerifyEmailCommand)
            return;

        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);

        switch (request)
        {
            // ── Yalnız işletme sahibi ──
            case CreateBranchCommand:
            case SetStaffRateCommand:
            case UpdateStaffAccessCommand:
            case CloseOvertimePeriodCommand:
            case UnlockOvertimeRecordCommand:
            case UpdateOvertimeSettingsCommand:
            case UpdateShiftPoolSettingsCommand:
            case GetSubscriptionQuery:
            case SendFeedbackCommand:
                Need(me, Owner);
                break;

            // ── Kendi verisi: kimlik token'dan gelir, kapsamı handler sınırlar ──
            case ListNotificationsQuery:
            case MarkNotificationReadCommand:
            case ResendVerificationCommand:
            case SubscribePushCommand:
            case UnsubscribePushCommand:
                break;
            case MyShiftsQuery:
            case MyTasksQuery:
            case MyAnnouncementsQuery:
            case MyTimeOffQuery:
            case CreateTimeOffCommand:
            case MyAvailabilitiesQuery:
            case RequestAvailabilityCommand:
            case WithdrawAvailabilityCommand:
            case ClockOutCommand:
            case ListShiftPoolQuery:
            case MyPoolOffersQuery:
            case GiveShiftCommand:
            case WithdrawShiftCommand:
            case MyShiftTradesQuery:
            case TradeColleaguesQuery:
            case TradeShiftOptionsQuery:
            case CreateShiftTradeCommand:
            case RespondShiftTradeCommand:
            case CancelShiftTradeCommand:
            case ListChecklistsQuery:
                Need(me, Staff);
                break;

            // ── Sonucu handler'da kapsama göre süzülen listeler ──
            case ListBranchesQuery:
            case ListStaffQuery:
            case ListPositionsQuery:
            case GetOvertimeSettingsQuery:
            case GetShiftPoolSettingsQuery:
                Need(me, Assistant);
                break;
            case PendingTimeOffQuery:
            case PendingAvailabilitiesQuery:
            case PendingShiftSwapsQuery:
            case PendingShiftTradesQuery:
            case ListOvertimeRecordsQuery:
            case ExportOvertimeRecordsQuery:
                Need(me, Manager);
                break;

            // ── İşletme geneli şablonlar (ücret kuralı handler'da) ──
            case CreatePositionCommand:
            case UpdatePositionCommand:
            case CreateChecklistCommand:
            case UpdateChecklistCommand:
            case DeleteChecklistCommand:
                Need(me, Manager);
                break;

            // ── Çizelge ──
            case ListShiftsQuery q:
                Need(me, Assistant); Branch(me, q.BranchId);
                break;
            case CopyWeekCommand c:
                Need(me, Assistant); Branch(me, c.BranchId);
                break;
            case PublishWeekCommand c:
                Need(me, Assistant); Branch(me, c.BranchId);
                break;
            case CreateShiftCommand c:
                Need(me, Assistant); Branch(me, c.BranchId);
                await AssigneeAsync(me, c.UserId, c.BranchId, ct);
                break;
            case UpdateShiftCommand c:
            {
                Need(me, Assistant);
                var s = await _db.Shifts.Where(x => x.Id == c.Id).Select(x => new { x.BranchId, x.UserId }).FirstOrDefaultAsync(ct);
                if (s is null) break;
                Branch(me, s.BranchId);
                if (c.UserId != s.UserId) await AssigneeAsync(me, c.UserId, s.BranchId, ct);
                break;
            }
            case DeleteShiftCommand c:
                Need(me, Assistant); Branch(me, await ShiftBranchAsync(c.Id, ct));
                break;
            case PublishShiftCommand c:
                Need(me, Assistant); Branch(me, await ShiftBranchAsync(c.Id, ct));
                break;

            // ── Havuz ve takas ──
            case TakeShiftCommand c:
                Need(me, Staff); Branch(me, await ShiftBranchAsync(c.ShiftId, ct));
                break;
            case DecideShiftSwapCommand c:
            {
                Need(me, Manager);
                var s = await _db.ShiftSwaps.Where(x => x.Id == c.SwapId)
                    .Select(x => new { x.Shift.BranchId, x.RequestedByUserId }).FirstOrDefaultAsync(ct);
                if (s is null) break;
                Branch(me, s.BranchId);
                await SubordinateAsync(me, s.RequestedByUserId, ct);
                break;
            }
            case DecideShiftTradeCommand c:
            {
                Need(me, Manager);
                var t = await _db.ShiftTrades.Where(x => x.Id == c.TradeId)
                    .Select(x => new { x.BranchId, x.RequesterUserId, x.TargetUserId }).FirstOrDefaultAsync(ct);
                if (t is null) break;
                Branch(me, t.BranchId);
                await SubordinateAsync(me, t.RequesterUserId, ct);
                await SubordinateAsync(me, t.TargetUserId, ct);
                break;
            }

            // ── İzin ve müsaitlik ──
            case DecideTimeOffCommand c:
            {
                Need(me, Manager);
                var user = await _db.TimeOffRequests.Where(x => x.Id == c.Id).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
                if (user is { } u) await SubordinateAsync(me, u, ct);
                break;
            }
            case ListTimeOffQuery q:
                Need(me, Manager); await PersonAsync(me, q.UserId, ct);
                break;
            case ListAvailabilitiesQuery q:
                Need(me, Assistant); await PersonAsync(me, q.UserId, ct);
                break;
            case CreateAvailabilityCommand c:
                Need(me, Manager); await PersonAsync(me, c.UserId, ct);
                break;
            case DecideAvailabilitiesCommand c:
            {
                Need(me, Manager);
                var users = await _db.Availabilities.Where(x => c.Ids.Contains(x.Id)).Select(x => x.UserId).Distinct().ToListAsync(ct);
                foreach (var u in users) await SubordinateAsync(me, u, ct);
                break;
            }
            case DeleteAvailabilityCommand c:
            {
                Need(me, Manager);
                var user = await _db.Availabilities.Where(x => x.Id == c.Id).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
                if (user is { } u) await PersonAsync(me, u, ct);
                break;
            }

            // ── Ekip ──
            case CreateStaffCommand c:
                Need(me, Manager); Branch(me, c.BranchId);
                await VerifiedAsync(me, ct);
                if (!me.IsOwner && c.Role <= me.Role)
                    throw new ForbiddenAccessException("Yöneticiyi yalnızca işletme sahibi davet edebilir.");
                break;
            case ResendInviteCommand c:
                Need(me, Manager); await SubordinateAsync(me, c.UserId, ct);
                await VerifiedAsync(me, ct);
                break;
            case DeactivateStaffCommand c:
                Need(me, Manager); await SubordinateAsync(me, c.UserId, ct);
                break;
            case ReactivateStaffCommand c:
                Need(me, Manager); await SubordinateAsync(me, c.UserId, ct);
                break;
            case ChangeStaffPositionCommand c:
                Need(me, Manager); await SubordinateAsync(me, c.UserId, ct);
                break;

            // ── Puantaj ──
            case ClockInCommand c:
                Need(me, Staff); await ClockBranchAsync(me, c.BranchId, ct);
                break;
            case ScanClockCommand c:
                Need(me, Staff); await ClockBranchAsync(me, c.BranchId, ct);
                break;
            case GetClockQrQuery q:
                Need(me, Assistant); Branch(me, q.BranchId);
                break;
            case ListTimeClocksQuery { Mine: true }:
                Need(me, Staff);
                break;
            case ListTimeClocksQuery q:
                Need(me, Assistant); BranchRequired(me, q.BranchId);
                break;
            case ApproveTimeClockCommand c:
                Need(me, Manager); await ClockRecordAsync(me, c.TimeClockId, ct);
                break;
            case CorrectTimeClockCommand c:
                Need(me, Manager); await ClockRecordAsync(me, c.TimeClockId, ct);
                break;

            // ── Mesai ve bordro ──
            case SetOvertimeApprovalCommand c:
                Need(me, Manager); await SubordinateAsync(me, c.UserId, ct);
                break;
            case GetOvertimeSummaryQuery q:
                Need(me, Manager); await PersonAsync(me, q.UserId, ct);
                break;
            case GetOvertimeRecordQuery q:
            {
                Need(me, Manager);
                var user = await _db.OvertimeRecords.Where(x => x.Id == q.Id).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
                if (user is { } u) await PersonAsync(me, u, ct);
                break;
            }

            // ── Görevler ──
            case ListTasksQuery q:
                Need(me, Assistant); Branch(me, q.BranchId);
                break;
            case CreateTaskCommand c:
                Need(me, Assistant); Branch(me, c.BranchId);
                await AssigneeAsync(me, c.AssignedUserId, c.BranchId, ct);
                break;
            case UpdateTaskCommand c:
            {
                Need(me, Assistant);
                var t = await _db.Tasks.Where(x => x.Id == c.Id).Select(x => new { x.BranchId, x.AssignedUserId }).FirstOrDefaultAsync(ct);
                if (t is null) break;
                Branch(me, t.BranchId);
                if (c.AssignedUserId != t.AssignedUserId) await AssigneeAsync(me, c.AssignedUserId, t.BranchId, ct);
                break;
            }
            case DeleteTaskCommand c:
                Need(me, Assistant); await TaskAsync(me, c.Id, ct);
                break;
            case MoveTaskCommand c:
                Need(me, Staff); await TaskAsync(me, c.Id, ct);
                break;

            // ── Kontrol listesi turları ──
            case StartChecklistRunCommand c:
                Need(me, Staff); Branch(me, c.BranchId);
                break;
            case CheckChecklistItemCommand c:
                Need(me, Staff); Branch(me, await RunBranchAsync(c.RunId, ct));
                break;
            case GetChecklistRunQuery q:
                Need(me, Staff); Branch(me, await RunBranchAsync(q.RunId, ct));
                break;
            case ListChecklistRunsQuery q:
                Need(me, Staff); Branch(me, q.BranchId);
                break;

            // ── Vardiya defteri ──
            case CreateShiftNoteCommand c:
                Need(me, Staff); Branch(me, c.BranchId);
                break;
            case ListShiftNotesQuery q:
                Need(me, Staff); Branch(me, q.BranchId);
                break;
            case DeleteShiftNoteCommand c:
                Need(me, Staff);
                Branch(me, await _db.ShiftNotes.Where(x => x.Id == c.Id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct));
                break;

            // ── Duyurular ──
            case CreateAnnouncementCommand c:
                Need(me, Manager); BranchRequired(me, c.BranchId);
                break;
            case ListAnnouncementsQuery q:
                Need(me, Manager); BranchRequired(me, q.BranchId);
                break;
            case GetAnnouncementQuery q:
            {
                Need(me, Staff);
                var a = await _db.Announcements.Where(x => x.Id == q.Id).Select(x => new { x.BranchId, x.TargetRole }).FirstOrDefaultAsync(ct);
                if (a is null) break;
                Branch(me, a.BranchId); // null = tüm şubeler, herkese açık
                if (a.TargetRole is { } target && target != me.Role && !me.AtLeast(Manager)) throw Denied();
                break;
            }

            // ── Fotoğraflar: bağlı olduğu kayda erişebilen erişir ──
            case CreateUploadUrlCommand c:
                Need(me, Staff); await AttachmentAsync(me, c.OwnerType, c.OwnerId, ct);
                break;
            case ConfirmAttachmentCommand c:
                Need(me, Staff); await AttachmentAsync(me, c.OwnerType, c.OwnerId, ct);
                break;
            case ListAttachmentsQuery q:
                Need(me, Staff); await AttachmentAsync(me, q.OwnerType, q.OwnerId, ct);
                break;

            default:
                throw new ForbiddenAccessException($"Bu istek için yetki kuralı tanımlı değil: {request.GetType().Name}");
        }
    }

    private static ForbiddenAccessException Denied() => new("Bu işlem için yetkin yok.");

    private static void Need(AccessScope me, RoleType role)
    {
        if (!me.AtLeast(role)) throw Denied();
    }

    private static void Branch(AccessScope me, Guid? branchId)
    {
        if (branchId is { } id && !me.HasBranch(id))
            throw new ForbiddenAccessException("Bu şubede yetkin yok.");
    }

    // Şube verilmezse tüm işletme demektir; o yalnız sahibindir.
    private static void BranchRequired(AccessScope me, Guid? branchId)
    {
        if (branchId is null && !me.IsOwner)
            throw new ForbiddenAccessException("Tüm şubeleri yalnızca işletme sahibi seçebilir.");
        Branch(me, branchId);
    }

    private async Task PersonAsync(AccessScope me, Guid userId, CancellationToken ct)
    {
        if (!me.IsOwner && !await me.VisibleUserIds(_db).AnyAsync(id => id == userId, ct))
            throw new ForbiddenAccessException("Bu kişi senin şubende değil.");
    }

    private async Task SubordinateAsync(AccessScope me, Guid userId, CancellationToken ct)
    {
        if (me.IsOwner || await me.SubordinateIds(_db).AnyAsync(id => id == userId, ct)) return;
        if (userId == me.UserId)
            throw new ForbiddenAccessException("Kendi kaydın için karar veremezsin; işletme sahibi karar verir.");
        await PersonAsync(me, userId, ct);
        throw new ForbiddenAccessException("Bir yönetici için yalnızca işletme sahibi karar verebilir.");
    }

    // Sahte adresle açılan hesap üzerinden başkalarına davet e-postası gönderilemesin.
    private async Task VerifiedAsync(AccessScope me, CancellationToken ct)
    {
        if (await _db.Users.AnyAsync(u => u.Id == me.UserId && u.EmailVerifiedAt == null, ct))
            throw new ForbiddenAccessException("Ekibini davet etmeden önce e-postanı doğrula. Sana gönderdiğimiz bağlantıya tıkla.");
    }

    // Yönetici ve kıdemli, vardiyayı/görevi yalnız o şubede çalışan birine verebilir.
    private async Task AssigneeAsync(AccessScope me, Guid? userId, Guid branchId, CancellationToken ct)
    {
        if (me.IsOwner || userId is not { } id) return;
        if (!await _db.UserBranches.AnyAsync(ub => ub.UserId == id && ub.BranchId == branchId, ct))
            throw new ForbiddenAccessException("Bu kişi bu şubede çalışmıyor.");
    }

    // Kendi şubesi ya da (sahibin başka şubeye yazdığı) yakın bir vardiyası olan şube.
    private async Task ClockBranchAsync(AccessScope me, Guid branchId, CancellationToken ct)
    {
        if (me.HasBranch(branchId)) return;
        var now = BusinessTime.Now();
        var from = now.AddDays(-1);
        var to = now.AddDays(1);
        if (!await _db.Shifts.AnyAsync(s => s.UserId == me.UserId && s.BranchId == branchId
                && s.EndTime > from && s.StartTime < to, ct))
            throw new ForbiddenAccessException("Bu şubede çalışmıyorsun; giriş yapamazsın.");
    }

    private async Task ClockRecordAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var t = await _db.TimeClocks.Where(x => x.Id == id).Select(x => new { x.BranchId, x.UserId }).FirstOrDefaultAsync(ct);
        if (t is null) return;
        Branch(me, t.BranchId);
        await SubordinateAsync(me, t.UserId, ct);
    }

    // Personel yalnız kendisine, pozisyonuna ya da kimseye atanmamış görevi taşıyabilir.
    private async Task TaskAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var t = await _db.Tasks.Where(x => x.Id == id)
            .Select(x => new { x.BranchId, x.AssignedUserId, x.AssignedPositionId }).FirstOrDefaultAsync(ct);
        if (t is null || t.AssignedUserId == me.UserId) return;
        Branch(me, t.BranchId);
        if (me.AtLeast(Assistant) || (t.AssignedUserId is null && t.AssignedPositionId is null)) return;
        if (t.AssignedUserId is null && t.AssignedPositionId is { } pos
            && await _db.Users.AnyAsync(u => u.Id == me.UserId && u.PositionId == pos, ct)) return;
        throw new ForbiddenAccessException("Bu görev sana atanmamış.");
    }

    private async Task AttachmentAsync(AccessScope me, AttachmentOwnerType type, Guid ownerId, CancellationToken ct)
    {
        if (type == AttachmentOwnerType.Task) await TaskAsync(me, ownerId, ct);
        else
            Branch(me, await _db.ChecklistRuns.Where(r => r.Items.Any(i => i.Id == ownerId))
                .Select(r => (Guid?)r.BranchId).FirstOrDefaultAsync(ct));
    }

    private Task<Guid?> ShiftBranchAsync(Guid id, CancellationToken ct)
        => _db.Shifts.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct);

    private Task<Guid?> RunBranchAsync(Guid id, CancellationToken ct)
        => _db.ChecklistRuns.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct);
}
