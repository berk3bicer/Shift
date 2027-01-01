using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Exceptions;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.Announcements.Audience;
using Shift.Application.Features.Announcements.Create;
using Shift.Application.Features.Announcements.Get;
using Shift.Application.Features.Announcements;
using Shift.Application.Features.Announcements.List;
using Shift.Application.Features.Announcements.Manage;
using Shift.Application.Features.Branches.Delete;
using Shift.Application.Features.ChecklistRuns.Delete;
using Shift.Application.Features.DayClosing;
using Shift.Application.Features.Notifications.Dismiss;
using Shift.Application.Features.Positions.Delete;
using Shift.Application.Features.Tasks.Favorites;
using Shift.Application.Features.Announcements.Mine;
using Shift.Application.Features.Announcements.Read;
using Shift.Application.Features.Attachments.Confirm;
using Shift.Application.Features.Attachments.List;
using Shift.Application.Features.Attachments.UploadUrl;
using Shift.Application.Features.Auth.AcceptInvite;
using Shift.Application.Features.Auth.ChangePassword;
using Shift.Application.Features.Auth.FixEmail;
using Shift.Application.Features.Auth.ForgotPassword;
using Shift.Application.Features.Auth.InviteInfo;
using Shift.Application.Features.Auth.Login;
using Shift.Application.Features.Auth.Logout;
using Shift.Application.Features.Auth.Refresh;
using Shift.Application.Features.Auth.Register;
using Shift.Application.Features.Auth.ResendVerification;
using Shift.Application.Features.Auth.ResetPassword;
using Shift.Application.Features.Auth.VerifyEmail;
using Shift.Application.Features.Shifts.CommonTimes;
using Shift.Application.Features.Shifts.CreateDays;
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
using Shift.Application.Features.Branches.Update;
using Shift.Application.Features.ChecklistRuns.Check;
using Shift.Application.Features.ChecklistRuns.Comment;
using Shift.Application.Features.ChecklistRuns.Correct;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Application.Features.ChecklistRuns.Logbook;
using Shift.Application.Features.ChecklistRuns.List;
using Shift.Application.Features.ChecklistRuns.Mine;
using Shift.Application.Features.ChecklistRuns.Start;
using Shift.Application.Features.Checklists.Create;
using Shift.Application.Features.Checklists.Delete;
using Shift.Application.Features.Checklists.List;
using Shift.Application.Features.Checklists.Update;
using Shift.Application.Features.Feedbacks;
using Shift.Application.Features.Notifications.List;
using Shift.Application.Features.Notifications.MarkAllRead;
using Shift.Application.Features.Notifications.MarkRead;
using Shift.Application.Features.Overtime.Approvals;
using Shift.Application.Features.Overtime.Close;
using Shift.Application.Features.Overtime.Mine;
using Shift.Application.Features.Overtime.Records.Export;
using Shift.Application.Features.Overtime.Records.Get;
using Shift.Application.Features.Overtime.Records.List;
using Shift.Application.Features.Overtime.Summary;
using Shift.Application.Features.Overtime.Unlock;
using Shift.Application.Features.Account;
using Shift.Application.Features.OvertimeSettings.Get;
using Shift.Application.Features.OvertimeSettings.Update;
using Shift.Application.Features.Positions.Create;
using Shift.Application.Features.Positions.List;
using Shift.Application.Features.Positions.Update;
using Shift.Application.Features.Push;
using Shift.Application.Features.Pulse;
using Shift.Application.Features.ShiftNotes.Create;
using Shift.Application.Features.ShiftNotes.Delete;
using Shift.Application.Features.ShiftNotes.List;
using Shift.Application.Features.ShiftNotes.Read;
using Shift.Application.Features.ShiftNotes.Resolve;
using Shift.Application.Features.ShiftNotes.Subjects;
using Shift.Application.Features.ShiftNotes.Summary;
using Shift.Application.Features.ShiftPool.Decide;
using Shift.Application.Features.ShiftPool.Give;
using Shift.Application.Features.ShiftPool.List;
using Shift.Application.Features.ShiftPool.Mine;
using Shift.Application.Features.ShiftPool.Pending;
using Shift.Application.Features.ShiftPool.State;
using Shift.Application.Features.ShiftPool.Take;
using Shift.Application.Features.ShiftPool.Withdraw;
using Shift.Application.Features.ShiftPoolSettings.Get;
using Shift.Application.Features.ShiftPoolSettings.Update;
using Shift.Application.Features.ShiftCover;
using Shift.Application.Features.ShiftTrades;
using Shift.Application.Features.ScheduleTemplates;
using Shift.Application.Features.Shifts.Compliance;
using Shift.Application.Features.Roles;
using Shift.Application.Features.Shifts.CopyWeek;
using Shift.Application.Features.Shifts.Create;
using Shift.Application.Features.Shifts.Delete;
using Shift.Application.Features.Shifts.List;
using Shift.Application.Features.Shifts.Mine;
using Shift.Application.Features.Shifts.Team;
using Shift.Application.Features.Shifts.PublishShift;
using Shift.Application.Features.Shifts.PublishWeek;
using Shift.Application.Features.Shifts.Update;
using Shift.Application.Features.Setup;
using Shift.Application.Features.Setup.Sectors;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.ChangePosition;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Application.Features.Staff.InviteCode;
using Shift.Application.Features.Staff.SetEmail;
using Shift.Application.Features.Staff.SetRate;
using Shift.Application.Features.Staff.UpdateAccess;
using Shift.Application.Features.Stock;
using Shift.Application.Features.Subscription;
using Shift.Application.Features.Tasks.Create;
using Shift.Application.Features.Tasks.Delete;
using Shift.Application.Features.Tasks.List;
using Shift.Application.Features.Tasks.Mine;
using Shift.Application.Features.Tasks.Move;
using Shift.Application.Features.Tasks.Reply;
using Shift.Application.Features.Tasks.Update;
using Shift.Application.Features.TimeClocks.Add;
using Shift.Application.Features.TimeClocks.Approve;
using Shift.Application.Features.TimeClocks.Breaks;
using Shift.Application.Features.TimeClocks.ClockIn;
using Shift.Application.Features.TimeClocks.ClockOut;
using Shift.Application.Features.TimeClocks.Correct;
using Shift.Application.Features.TimeClocks.Decide;
using Shift.Application.Features.TimeClocks.History;
using Shift.Application.Features.TimeClocks.List;
using Shift.Application.Features.TimeClocks.Qr;
using Shift.Application.Features.TimeClocks.Offline;
using Shift.Application.Features.TimeClocks.Scan;
using Shift.Application.Features.TimeClocks.Screens;
using Shift.Application.Features.TimeOff.Approved;
using Shift.Application.Features.TimeOff.Cancel;
using Shift.Application.Features.TimeOff.Create;
using Shift.Application.Features.TimeOff.Decide;
using Shift.Application.Features.TimeOff.List;
using Shift.Application.Features.TimeOff.Mine;
using Shift.Application.Features.TimeOff.Pending;
using Shift.Application.Features.Documents;
using Shift.Application.Features.Staff.Detail;
using Shift.Application.Features.Staff.Lists;
using Shift.Application.Features.Overtime.Readiness;
using Shift.Application.Features.PayItems;
using Shift.Application.Features.Expenses;
using Shift.Application.Features.PayrollFiles;
using Shift.Application.Features.TimeOff.Balance;
using Shift.Application.Features.Timesheets;
using Shift.Application.Features.Tips;
using Shift.Application.Features.Training;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Authorization;

// YETKİ TABLOSU (spec 3): her isteğin "hangi izin + hangi şube/kişi" kuralı TEK yerde.
// Rollerin izinleri: Domain/Entities/CustomRole.cs (Permissions.Of). Sahibin işleri izinle açılmaz.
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
        if (request is AskPriceCommand or RegisterCommand or LoginCommand or RefreshCommand or LogoutCommand
            or AcceptInviteCommand or InviteInfoQuery or ForgotPasswordCommand or ResetPasswordCommand
            or VerifyEmailCommand
            or ClockScreenCodeQuery) // şube ekranı: kimliği cihazdaki anahtar, handler bakar
            return;

        if (PilotMode.Closes(request)) throw new ForbiddenAccessException(PilotMode.Message);
        // Saat ücreti girişi de kapalı: pozisyonun ücreti bordronun girdisidir.
        if (PilotMode.Enabled && request is CreatePositionCommand { HourlyRate: not null } or UpdatePositionCommand { HourlyRate: not null })
            throw new ForbiddenAccessException(PilotMode.Message);
        // Hastalık izni sağlık verisidir: pilotta seçilemez, yönetici de bu türde izin giremez.
        if (PilotMode.Enabled && request is CreateTimeOffCommand { Type: TimeOffType.Sick } or RecordTimeOffCommand { Type: TimeOffType.Sick })
            throw new ForbiddenAccessException("Hastalık izni pilot sürümünde kapalı: sağlık bilgisi toplanmaz.");

        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);

        switch (request)
        {
            // ── Yalnız işletme sahibi ──
            case CreateBranchCommand:
            case UpdateBranchCommand:
            case DeleteBranchCommand:
            case EraseStaffCommand:
            case SetStaffRateCommand:
            case UpdateStaffAccessCommand:
            case ListRolesQuery:
            case SaveRoleCommand:
            case DeleteRoleCommand:
            case CloseOvertimePeriodCommand:
            case UnlockOvertimeRecordCommand:
            case UpdateOvertimeSettingsCommand:
            case UpdateLaborCheckSettingsCommand:
            case UpdatePublishReminderCommand:
            case UpdatePulseSettingsCommand:
            case UpdatePayVisibilityCommand:
            case GetDailyWorkQuery:
            case UpdateDailyWorkCommand:
            case UpdateShiftPoolSettingsCommand:
            case GetSubscriptionQuery:
            case RedeemCodeCommand:
            case SendFeedbackCommand:
            case AddPayItemCommand:   // para kalemine yalnız sahip karar verir
            case DecideAdvanceCommand:
            case CancelPayItemCommand:
            case UpdateAdvanceSettingsCommand:
            case ExpensesQuery:       // işletme gideri yalnız sahipte
            case AddExpenseCommand:
            case CancelExpenseCommand:
                Need(me, Owner);
                break;

            // ── Kendi verisi: kimlik token'dan gelir, kapsamı handler sınırlar ──
            case ListNotificationsQuery:
            case MarkNotificationReadCommand:
            case MarkAllNotificationsReadCommand:
            case DismissNotificationCommand:
            case DismissReadNotificationsCommand:
            case ResendVerificationCommand:
            case FixMyEmailCommand:
            case ChangePasswordCommand:
            case SubscribePushCommand:
            case UnsubscribePushCommand:
                break;
            case MyShiftsQuery:
            case MyTasksQuery:
            case MyAnnouncementsQuery:
            case ReadAnnouncementsCommand:
            case MyTimeOffQuery:
            case CreateTimeOffCommand:
            case WithdrawTimeOffCommand:
            case MyAvailabilitiesQuery:
            case RequestAvailabilityCommand:
            case WithdrawAvailabilityCommand:
            case ClockOutCommand:
            case StartBreakCommand:
            case EndBreakCommand:
            case CancelBreakRequestCommand:
            case ListShiftPoolQuery:
            case ShiftPoolStateQuery:
            case MyPoolOffersQuery:
            case MyCoverOffersQuery:
            case RespondCoverCommand:
            case GiveShiftCommand:
            case WithdrawShiftCommand:
            case MyShiftTradesQuery:
            case TradeColleaguesQuery:
            case TradeShiftOptionsQuery:
            case CreateShiftTradeCommand:
            case RespondShiftTradeCommand:
            case CancelShiftTradeCommand:
            case ListChecklistsQuery:
            case MyChecklistsQuery:
            case MyPulseQuery:
            case SavePulseCommand:
            case DeletePulseCommand:
            case MyThanksQuery:
            case MyHoursQuery:
            case MyTrainingQuery:
            case MyLeaveQuery:
            case RequestAdvanceCommand:
            case WithdrawAdvanceCommand:
            case MyPayItemsQuery:
            case GetAdvanceSettingsQuery:
            case RespondTimesheetCommand:   // kendi kaydı olduğunu handler doğrular
                Need(me, Staff);
                break;

            // ── Sonucu handler'da kapsama göre süzülen listeler ──
            case ListBranchesQuery:
            case ListStaffQuery:
            case ListPositionsQuery:
                Panel(me);
                break;
            case GetOvertimeSettingsQuery:
            case GetLaborCheckSettingsQuery:
            case GetPublishReminderQuery:
            case GetPulseSettingsQuery:
            case GetPayVisibilityQuery:
            case GetShiftPoolSettingsQuery:
                // Çizelge, puantaj ve rapor bu ayarları okur.
                Need(me, Permission.Schedule | Permission.TimeClock | Permission.Pay | Permission.Reports);
                break;
            case PendingTimeOffQuery:
            case ApprovedTimeOffQuery:
            case PendingAvailabilitiesQuery:
                Need(me, Permission.TimeOff);
                break;
            case PendingShiftSwapsQuery:
            case PendingShiftTradesQuery:
                Need(me, Permission.ShiftRequests);
                break;
            case ListOvertimeRecordsQuery:
            case ExportOvertimeRecordsQuery:
                Payroll(me);
                break;

            // ── Başlangıç kartı ──
            case SetupGuideQuery:
            case CloseSetupGuideCommand:
            case ApplySectorPackCommand:
                Need(me, Owner);
                break;
            case SectorPackQuery:   // hazır örnekler: liste ya da eğitim kartı hazırlayan (sahipte ikisi de açık)
                Need(me, Permission.Checklists | Permission.TrainingCards);
                break;

            // ── İşletme geneli şablonlar (ücret kuralı handler'da) ──
            case CreatePositionCommand:
                Need(me, Permission.Team);
                break;
            case DeletePositionCommand:
            case UpdatePositionCommand:   // ortak kayıt: tek şubenin yöneticisi diğer şubelerin pozisyonunu değiştiremesin
                Need(me, Permission.Team);
                if (!await me.CoversAllAsync(_db, ct))
                    throw new ForbiddenAccessException("Pozisyonlar bütün şubelerde ortak. Yalnız işletme sahibi ya da bütün şubelere bakan yetkili değiştirebilir.");
                break;

            // ── Çizelge ──
            case TeamScheduleQuery q:     // personel, çalıştığı şubenin yayınlanmış haftasını görür
                Need(me, Staff); Branch(me, q.BranchId);
                break;
            case ListShiftsQuery q:
                Panel(me); Branch(me, q.BranchId);
                break;
            case ScheduleComplianceQuery q:
                Need(me, Permission.Schedule); Branch(me, q.BranchId);
                break;
            case SetLaborReasonCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                break;
            case CopyWeekCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                break;
            case DeleteDraftsCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                break;
            case ListScheduleTemplatesQuery q:
                Need(me, Permission.Schedule); Branch(me, q.BranchId);
                break;
            case PlanWeekCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                break;
            case SaveScheduleTemplateCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                break;
            case RenameScheduleTemplateCommand c:
                Need(me, Permission.Schedule); Branch(me, await TemplateBranchAsync(c.Id, ct));
                break;
            case DeleteScheduleTemplateCommand c:
                Need(me, Permission.Schedule); Branch(me, await TemplateBranchAsync(c.Id, ct));
                break;
            case ApplyScheduleTemplateCommand c:
                Need(me, Permission.Schedule); Branch(me, await TemplateBranchAsync(c.Id, ct));
                break;
            case PublishWeekCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                break;
            case CreateShiftCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                await AssigneeAsync(me, c.UserId, c.BranchId, ct);
                break;
            case CreateShiftDaysCommand c:
                Need(me, Permission.Schedule); Branch(me, c.BranchId);
                await AssigneeAsync(me, c.UserId, c.BranchId, ct);
                break;
            case CommonShiftTimesQuery q:
                Panel(me); Branch(me, q.BranchId);
                break;
            case UpdateShiftCommand c:
            {
                Need(me, Permission.Schedule);
                var s = await _db.Shifts.Where(x => x.Id == c.Id).Select(x => new { x.BranchId, x.UserId }).FirstOrDefaultAsync(ct);
                if (s is null) break;
                Branch(me, s.BranchId);
                if (c.UserId != s.UserId) await AssigneeAsync(me, c.UserId, s.BranchId, ct);
                break;
            }
            case DeleteShiftCommand c:
                Need(me, Permission.Schedule); Branch(me, await ShiftBranchAsync(c.Id, ct));
                break;
            case PublishShiftCommand c:
                Need(me, Permission.Schedule); Branch(me, await ShiftBranchAsync(c.Id, ct));
                break;

            // ── Yerine bul ──
            case ShiftCoverQuery q:
                Need(me, Permission.Schedule); Branch(me, await ShiftBranchAsync(q.ShiftId, ct));
                break;
            case OpenCoversQuery q:
                Need(me, Permission.Schedule); Branch(me, q.BranchId);
                break;
            case AskCoverCommand c:
                Need(me, Permission.Schedule); Branch(me, await ShiftBranchAsync(c.ShiftId, ct));
                break;
            case CancelCoverCommand c:
                Need(me, Permission.Schedule); Branch(me, await ShiftBranchAsync(c.ShiftId, ct));
                break;

            // ── Havuz ve takas ──
            case TakeShiftCommand c:
                Need(me, Staff); Branch(me, await ShiftBranchAsync(c.ShiftId, ct));
                break;
            case DecideShiftSwapCommand c:
            {
                Need(me, Permission.ShiftRequests);
                var s = await _db.ShiftSwaps.Where(x => x.Id == c.SwapId)
                    .Select(x => new { x.Shift.BranchId, x.RequestedByUserId }).FirstOrDefaultAsync(ct);
                if (s is null) break;
                Branch(me, s.BranchId);
                await SubordinateAsync(me, s.RequestedByUserId, ct);
                break;
            }
            case DecideShiftTradeCommand c:
            {
                Need(me, Permission.ShiftRequests);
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
                Need(me, Permission.TimeOff); await TimeOffOwnerAsync(me, c.Id, ct);
                break;
            case CancelTimeOffCommand c:
                Need(me, Permission.TimeOff); await TimeOffOwnerAsync(me, c.Id, ct);
                break;
            case ListTimeOffQuery q:
                Need(me, Permission.TimeOff); await PersonAsync(me, q.UserId, ct);
                break;
            case ListAvailabilitiesQuery q:
                Need(me, Permission.Schedule | Permission.TimeOff); await PersonAsync(me, q.UserId, ct);
                break;
            case CreateAvailabilityCommand c:
                Need(me, Permission.TimeOff); await PersonAsync(me, c.UserId, ct);
                break;
            case DecideAvailabilitiesCommand c:
            {
                Need(me, Permission.TimeOff);
                var users = await _db.Availabilities.Where(x => c.Ids.Contains(x.Id)).Select(x => x.UserId).Distinct().ToListAsync(ct);
                foreach (var u in users) await SubordinateAsync(me, u, ct);
                break;
            }
            case DeleteAvailabilityCommand c:
            {
                Need(me, Permission.TimeOff);
                var user = await _db.Availabilities.Where(x => x.Id == c.Id).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
                if (user is { } u) await PersonAsync(me, u, ct);
                break;
            }

            // ── Vardiya nabzı ve takdir (cevaplar handler'da kapsama göre süzülür) ──
            case PulseWeekQuery q:
                Need(me, Permission.Pulse); Branch(me, q.BranchId);
                break;
            case SayThanksCommand c:
                Need(me, Permission.Pulse); Branch(me, c.BranchId);
                await ThankAsync(me, c.UserId, c.BranchId, ct);
                break;

            // ── Eğitim kartları ve beceri tablosu (ortak kartı yalnız bütün şubelere yetkili olan değiştirir) ──
            case TrainingBoardQuery q:
                Need(me, Permission.Training); Branch(me, q.BranchId);
                break;
            case SkillGapsQuery q:
                Need(me, Permission.Schedule); Branch(me, q.BranchId);
                break;
            case SaveTrainingCardCommand c:
                Need(me, Permission.TrainingCards);
                if (c.Id is { } cardId) await TrainingCardAsync(me, cardId, ct);
                await SharedBranchAsync(me, c.BranchId, "kartını", "kart", ct);
                break;
            case DeleteTrainingCardCommand c:
                Need(me, Permission.TrainingCards); await TrainingCardAsync(me, c.Id, ct);
                break;
            case DeleteTrainingPhotoCommand c:
            {
                Need(me, Permission.TrainingCards);
                var card = await _db.Attachments.Where(a => a.Id == c.AttachmentId && a.OwnerType == AttachmentOwnerType.TrainingCard)
                    .Select(a => (Guid?)a.OwnerId).FirstOrDefaultAsync(ct);
                if (card is { } id) await TrainingCardAsync(me, id, ct);
                break;
            }
            case MarkTrainingReadyCommand c:
                Need(me, Staff); Branch(me, await _db.TrainingCards.Where(x => x.Id == c.CardId).Select(x => x.BranchId).FirstOrDefaultAsync(ct));
                break;
            case ApproveTrainingCommand c:
                Need(me, Staff);
                Branch(me, await _db.TrainingCards.Where(x => x.Id == c.CardId).Select(x => x.BranchId).FirstOrDefaultAsync(ct));
                await TrainAsync(me, c, ct);
                break;

            // ── Personel belgeleri ve dosyaları (KVKK): "Belgeler" izni, yalnız karar verebildiği kişiler; kimse
            //    kendininkine karar veremez. İstenen belge türleri sahibindir. Herkes kendi listesini görür ve gönderir;
            //    çizelgeyi yapan yalnız "çizelgede uyar" denen belgenin eksiğini görür. ──
            case SaveDocumentTypeCommand:
            case DeleteDocumentTypeCommand:
                Need(me, Owner);
                break;
            case DocumentBoardQuery q:
                Need(me, Permission.Documents); Branch(me, q.BranchId);
                break;
            case PersonDocumentsQuery q:
                Need(me, Permission.Documents); await SubordinateAsync(me, q.UserId, ct);
                break;
            case MarkDocumentCommand c:
                Need(me, Permission.Documents); await SubordinateAsync(me, c.UserId, ct);
                break;
            case UploadDocumentFileCommand c:
                Need(me, Permission.Documents); await SubordinateAsync(me, c.UserId, ct);
                break;
            case SetDocumentExpiryCommand c:
                Need(me, Permission.Documents); await DocumentOwnerAsync(me, c.DocumentId, ct);
                break;
            case DeleteDocumentCommand c:
                Need(me, Permission.Documents); await DocumentOwnerAsync(me, c.DocumentId, ct);
                break;
            case DecideDocumentFileCommand c:
            {
                Need(me, Permission.Documents);
                var owner = await _db.DocumentFiles.Where(f => f.Id == c.Id).Select(f => (Guid?)f.UserId).FirstOrDefaultAsync(ct);
                if (owner is { } u) await SubordinateAsync(me, u, ct);
                break;
            }
            // Dosya uçları yetkisize "yok" der: kimin hangi dosyası olduğu sızmaz. Kişi kendi güncel dosyasını indirir.
            case DocumentFileQuery q:
            {
                var f = await _db.DocumentFiles.Where(x => x.Id == q.Id).Select(x => new { x.UserId, x.ReplacedAt }).FirstOrDefaultAsync(ct);
                if (f is null || (f.UserId == me.UserId && f.ReplacedAt == null)) break;
                await FileAccessAsync(me, f.UserId, ct);
                break;
            }
            case DeleteDocumentFileCommand c:
            {
                var f = await _db.DocumentFiles.Where(x => x.Id == c.Id)
                    .Select(x => new { x.UserId, x.UploadedByUserId, x.Status }).FirstOrDefaultAsync(ct);
                if (f is null || (f.UserId == me.UserId && f.UploadedByUserId == me.UserId && f.Status == DocumentFileStatus.Pending)) break;
                await FileAccessAsync(me, f.UserId, ct);
                break;
            }
            case MyDocumentsQuery:
            case UploadMyDocumentFileCommand:
                Need(me, Staff);
                break;
            case ScheduleDocumentsQuery q:
                Need(me, Permission.Schedule); Branch(me, q.BranchId);
                break;

            // ── Kişi sayfası ve işe giriş / çıkış listesi: "Ekip" izni ve karar verebildiği kişi; şablon sahibin ──
            case StaffDetailQuery q:
                Panel(me);
                if (!me.IsOwner && !await me.VisibleUserIds(_db).AnyAsync(id => id == q.UserId, ct))
                    throw new KeyNotFoundException("Kullanıcı bulunamadı.");
                break;
            case StaffListsQuery q:
                Need(me, Permission.Team); await SubordinateAsync(me, q.UserId, ct);
                break;
            case StartStaffListCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct);
                break;
            case SetLeavingOnCommand c:
                Need(me, Permission.Team); await ListOwnerAsync(me, c.Id, ct);
                break;
            case CloseStaffListCommand c:
                Need(me, Permission.Team); await ListOwnerAsync(me, c.Id, ct);
                break;
            case DeleteStaffListCommand c:
                Need(me, Permission.Team); await ListOwnerAsync(me, c.Id, ct);
                break;
            case AddListStepCommand c:
                Need(me, Permission.Team); await ListOwnerAsync(me, c.ListId, ct);
                break;
            case SetListStepCommand c:
                Need(me, Permission.Team); await StepOwnerAsync(me, c.Id, ct);
                break;
            case DeleteListStepCommand c:
                Need(me, Permission.Team); await StepOwnerAsync(me, c.Id, ct);
                break;
            case ListTemplateQuery:
            case SaveListTemplateCommand:
                Need(me, Owner);
                break;

            // ── Bahşiş: yönetici kendi şubesinde dağıtır, kendi payını düzeltemez (handler); puanları sahip belirler ──
            case TipBoardQuery q:
                Need(me, Permission.Tips); Branch(me, q.BranchId);
                break;
            case TipPreviewQuery q:
                Need(me, Permission.Tips); Branch(me, q.BranchId);
                break;
            case DistributeTipsCommand c:
                Need(me, Permission.Tips); Branch(me, c.BranchId);
                break;
            case MarkTipsPaidCommand c:
                if (c.Paid) Need(me, Permission.Tips);
                else Need(me, Owner);   // "ödendi" kaydını yalnız sahip geri açar
                await TipPoolAsync(me, c.Id, ct);
                break;
            case DeleteTipsCommand c:
                Need(me, Permission.Tips); await TipPoolAsync(me, c.Id, ct);
                break;
            case SetTipPointsCommand:
                Need(me, Owner);
                break;
            case MyTipsQuery:
                Need(me, Staff);
                break;

            // ── Ekip ──
            case CreateStaffCommand c:
                Need(me, Permission.Team);
                foreach (var branch in c.BranchIds ?? []) Branch(me, branch);
                // Doğrulama yalnız e-posta gidecekse aranır.
                if (!string.IsNullOrWhiteSpace(c.Email)) await VerifiedAsync(me, ct);
                // Kimse kendisinden yetkilisini ekleyemez: yönetici kıdemli ve personel, özel roldeki yalnız personel davet eder.
                if (!me.IsOwner && c.Role != Staff && !(c.Role == Assistant && me.Role == Manager))
                    throw new ForbiddenAccessException(me.Role == Manager
                        ? "Yöneticiyi, eğitmeni ve özel rolleri yalnızca işletme sahibi davet edebilir."
                        : "Bu rolle yalnızca personel davet edebilirsin.");
                if (!me.IsOwner && c.AllBranches)
                    throw new ForbiddenAccessException("Bütün şubelere yetkiyi yalnızca işletme sahibi verebilir.");
                break;
            case InviteStaffListCommand c:   // hepsi personel rolüyle davet edilir
                Need(me, Permission.Team); Branch(me, c.BranchId);
                if (c.Rows?.Any(x => !string.IsNullOrWhiteSpace(x?.Email)) == true) await VerifiedAsync(me, ct);
                break;
            case CreateInviteCodeCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct);
                await VerifiedAsync(me, ct);
                break;
            case SetStaffEmailCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct);
                await VerifiedAsync(me, ct);
                break;
            case ResendInviteCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct);
                await VerifiedAsync(me, ct);
                break;
            case DeactivateStaffCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct); await OnlyMyBranchesAsync(me, c.UserId, ct);
                break;
            case ReactivateStaffCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct); await OnlyMyBranchesAsync(me, c.UserId, ct);
                break;
            case ChangeStaffPositionCommand c:
                Need(me, Permission.Team); await SubordinateAsync(me, c.UserId, ct);
                break;

            // ── Puantaj ──
            case ClockInCommand c:
                Need(me, Staff); await ClockBranchAsync(me, c.BranchId, ct);
                break;
            case ScanClockCommand c:
                Need(me, Staff); await ClockBranchAsync(me, c.BranchId, ct);
                break;
            case OfflineClockCommand c:
                Need(me, Staff); await ClockBranchAsync(me, c.BranchId, ct);
                break;
            case GetClockQrQuery q:
                Need(me, Permission.TimeClock); Branch(me, q.BranchId);
                break;
            case ClockRuleQuery:
            case ListTimeClocksQuery { Mine: true }:
                Need(me, Staff);
                break;
            case ListTimeClocksQuery q:
                Need(me, Permission.TimeClock); BranchRequired(me, q.BranchId);
                break;
            case ApproveTimeClockCommand c:
                Need(me, Permission.ClockFix); await ClockRecordAsync(me, c.TimeClockId, ct);
                break;
            case CorrectTimeClockCommand c:
                Need(me, Permission.ClockFix); await ClockRecordAsync(me, c.TimeClockId, ct);
                break;
            // Geçmişi okumak düzeltmeyle aynı yetkidir; kişi kendi kaydınınkini de görebilir.
            case ClockHistoryQuery q:
                Need(me, Permission.ClockFix); await ClockRecordAsync(me, q.TimeClockId, ct, ownToo: true);
                break;
            case DecideClockRequestCommand c:
                Need(me, Permission.ClockFix); await ClockRecordAsync(me, c.TimeClockId, ct);
                break;
            case AddTimeClockCommand c:
                Need(me, Permission.ClockFix); Branch(me, c.BranchId);
                await SubordinateAsync(me, c.UserId, ct); await AssigneeAsync(me, c.UserId, c.BranchId, ct);
                break;
            case DecideClockBreakCommand c:
                Need(me, Permission.ClockFix); await ClockRecordAsync(me, await BreakRecordAsync(c.BreakId, ct), ct);
                break;
            case SaveClockBreakCommand c:
                Need(me, Permission.ClockFix);
                await ClockRecordAsync(me, c.BreakId is { } edited ? await BreakRecordAsync(edited, ct) : c.TimeClockId ?? Guid.Empty, ct);
                break;
            case DeleteClockBreakCommand c:
                Need(me, Permission.ClockFix); await ClockRecordAsync(me, await BreakRecordAsync(c.BreakId, ct), ct);
                break;
            case UpdateClockModeCommand:
            case SaveBreakTypesCommand:
                Need(me, Permission.ClockSettings);
                break;
            // Kurulan ekran, kuran kişi ayrılsa da kod gösterir: kıdemli kodu açabilir ama ekran kuramaz.
            case CreateClockScreenCommand c:
                Need(me, Permission.ClockFix); Branch(me, c.BranchId);
                break;
            case ListClockScreensQuery q:
                Need(me, Permission.ClockFix); Branch(me, q.BranchId);
                break;
            case RemoveClockScreenCommand c:
                Need(me, Permission.ClockFix);
                Branch(me, await _db.ClockScreens.Where(s => s.Id == c.Id).Select(s => (Guid?)s.BranchId).FirstOrDefaultAsync(ct));
                break;

            // ── Mesai ve bordro ──
            case SetOvertimeApprovalCommand c:
                Need(me, Permission.ClockFix); await SubordinateAsync(me, c.UserId, ct);
                break;
            case GetOvertimeSummaryQuery q:
                Need(me, Permission.Reports | Permission.Pay); await PayAsync(me, q.UserId, ct);
                break;
            case GetOvertimeRecordQuery q:
            {
                Payroll(me);
                var user = await _db.OvertimeRecords.Where(x => x.Id == q.Id).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
                if (user is { } u) await PayAsync(me, u, ct);
                break;
            }

            // ── Ay sonu: izin bakiyesi ──
            case LeaveBalancesQuery:
                Need(me, Permission.TimeOff);
                break;
            case LeaveCardQuery q:
                Need(me, Permission.TimeOff);
                if (q.UserId != me.UserId) await SubordinateAsync(me, q.UserId, ct);
                break;
            case SetLeaveSetupCommand c:
                Need(me, Permission.TimeOff); await SubordinateAsync(me, c.UserId, ct);
                break;
            case AddLeaveAdjustmentCommand c:
                Need(me, Permission.TimeOff); await SubordinateAsync(me, c.UserId, ct);
                break;
            case RemoveLeaveAdjustmentCommand c:
            {
                Need(me, Permission.TimeOff);
                var user = await _db.LeaveEntries.Where(x => x.Id == c.Id).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
                if (user is { } u) await SubordinateAsync(me, u, ct);
                break;
            }
            case RecordTimeOffCommand c:
                Need(me, Permission.TimeOff); await SubordinateAsync(me, c.UserId, ct);
                break;
            case TimeOffPreviewQuery q:   // personel kendi talebini yazarken de görür
                if (q.UserId is { } other && other != me.UserId)
                {
                    Need(me, Permission.TimeOff); await SubordinateAsync(me, other, ct);   // bakiyeyi yalnız karar veren görür
                }
                else Need(me, Staff);
                break;

            // ── Ay sonu: avans listesi, puantaj cetveli, hazırlık ──
            case PayItemsQuery:
            case MonthReadinessQuery:
                Payroll(me);
                break;
            // ── Bordro dosyası: ücret izni ──
            case PayrollFileQuery q:
                Payroll(me); Branch(me, q.BranchId);
                break;
            case PreviewPayrollFileQuery q:
                Payroll(me); Branch(me, q.Options?.BranchId);
                break;
            case FillPayrollFileCommand c:
                Payroll(me); Branch(me, c.Options?.BranchId);
                break;
            case PreviewZirveQuery q:
                Payroll(me); Branch(me, q.BranchId);
                break;
            case ZirveFileQuery q:
                Payroll(me); Branch(me, q.BranchId);
                break;
            case ReadPayrollFileQuery:
            case DeletePayrollLayoutCommand:
                Payroll(me);
                break;
            case SetPayrollPeopleCommand c:
                Payroll(me);
                foreach (var item in c.Items ?? []) await PayAsync(me, item.UserId, ct);
                break;
            case TimesheetQuery q:
                Need(me, Permission.Reports | Permission.Pay | Permission.TimeClock); Branch(me, q.BranchId);
                break;
            case ExportTimesheetQuery q:   // yalnız giriş çıkışları görmek dosya almaya yetmez
                Need(me, Permission.Reports | Permission.Pay | Permission.ClockFix); Branch(me, q.BranchId);
                break;
            case SendTimesheetsCommand c:
                Need(me, Permission.ClockFix);
                foreach (var u in c.UserIds ?? []) await SubordinateAsync(me, u, ct);
                break;

            // ── Görevler ──
            case ListTasksQuery q:
                Need(me, Permission.Tasks); Branch(me, q.BranchId);
                break;
            case CreateTaskCommand c:
                Need(me, Permission.Tasks); Branch(me, c.BranchId);
                await AssigneeAsync(me, c.AssignedUserId, c.BranchId, ct);
                if (c.NoteId is { } fromNote) await NoteAsync(me, fromNote, ct);
                break;
            case UpdateTaskCommand c:
            {
                Need(me, Permission.Tasks);
                var t = await _db.Tasks.Where(x => x.Id == c.Id).Select(x => new { x.BranchId, x.AssignedUserId }).FirstOrDefaultAsync(ct);
                if (t is null) break;
                Branch(me, t.BranchId);
                if (c.AssignedUserId != t.AssignedUserId) await AssigneeAsync(me, c.AssignedUserId, t.BranchId, ct);
                break;
            }
            case DeleteTaskCommand c:
                Need(me, Permission.Tasks); await TaskAsync(me, c.Id, ct);
                break;
            case DeleteDoneTasksCommand c:
                Need(me, Permission.Tasks); Branch(me, c.BranchId);
                break;
            case MoveTaskCommand c:
                Need(me, Staff); await TaskAsync(me, c.Id, ct);
                break;
            case ReplyTaskCommand c:
                Need(me, Staff); await TaskAsync(me, c.Id, ct);
                break;

            case ListFavoriteTasksQuery:
            case DeleteFavoriteTaskCommand:
            case SaveFavoriteTaskCommand:
                Need(me, Permission.Tasks);
                break;
            case CreateTasksFromFavoritesCommand c:
                Need(me, Permission.Tasks); Branch(me, c.BranchId);
                await AssigneeAsync(me, c.AssignedUserId, c.BranchId, ct);
                break;

            // ── Stok ve sipariş: her kayıt tek şubenindir ──
            case StockBoardQuery q:
                Need(me, Permission.Stock); Branch(me, q.BranchId);
                break;
            case StockAttentionQuery q:
                Need(me, Permission.Stock); Branch(me, q.BranchId);
                break;
            case SaveStockItemCommand c:
                Need(me, Permission.Stock); Branch(me, c.BranchId);
                break;
            case AddStockItemsCommand c:
                Need(me, Permission.Stock); Branch(me, c.BranchId);
                break;
            case CountStockCommand c:
                Need(me, Permission.Stock); Branch(me, c.BranchId);
                break;
            case CopyStockCommand c:
                Need(me, Permission.Stock); Branch(me, c.FromBranchId); Branch(me, c.ToBranchId);
                break;
            case SaveSupplierCommand c:
                Need(me, Permission.Stock); Branch(me, c.BranchId);
                break;
            case SaveStockOrderCommand c:
                Need(me, Permission.Stock); Branch(me, c.BranchId);
                break;
            case DeleteStockItemCommand c:
                Need(me, Permission.Stock); await StockItemAsync(me, c.Id, ct);
                break;
            case WasteStockCommand c:
                Need(me, Permission.Stock); await StockItemAsync(me, c.ItemId, ct);
                break;
            case StockHistoryQuery q:
                Need(me, Permission.Stock); await StockItemAsync(me, q.ItemId, ct);
                break;
            case DeleteSupplierCommand c:
                Need(me, Permission.Stock);
                Branch(me, await _db.Suppliers.Where(x => x.Id == c.Id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct));
                break;
            case StockOrderQuery q:
                Need(me, Permission.Stock); await StockOrderAsync(me, q.Id, ct);
                break;
            case SendStockOrderCommand c:
                Need(me, Permission.Stock); await StockOrderAsync(me, c.Id, ct);
                break;
            case ReceiveStockOrderCommand c:
                Need(me, Permission.Stock); await StockOrderAsync(me, c.Id, ct);
                break;
            case CancelStockOrderCommand c:
                Need(me, Permission.Stock); await StockOrderAsync(me, c.Id, ct);
                break;

            // ── Günü kapat ──
            case DayCloseQuery q:
                Need(me, Permission.DayClose); Branch(me, q.BranchId);
                break;
            case DayCloseHistoryQuery q:
                Need(me, Permission.DayClose); Branch(me, q.BranchId);
                break;
            case CloseDayCommand c:
                Need(me, Permission.DayClose); Branch(me, c.BranchId);
                break;
            case ReopenDayCommand c:
            {
                Need(me, Permission.DayClose);
                var d = await _db.DayCloses.Where(x => x.Id == c.Id).Select(x => new { x.BranchId, x.ClosedByUserId }).FirstOrDefaultAsync(ct);
                if (d is null) break;
                Branch(me, d.BranchId);
                if (!DayCloseHandlers.CanReopen(me, d.ClosedByUserId)) throw Denied();
                break;
            }

            // ── Kontrol listesi şablonları: bütün şubelere açık listeyi yalnız hepsine yetkili olan değiştirir ──
            case CreateChecklistCommand c:
                Need(me, Permission.Checklists); await ChecklistBranchAsync(me, c.BranchId, ct);
                break;
            case UpdateChecklistCommand c:
                Need(me, Permission.Checklists); await ChecklistAsync(me, c.Id, ct); await ChecklistBranchAsync(me, c.BranchId, ct);
                break;
            case DeleteChecklistCommand c:
                Need(me, Permission.Checklists); await ChecklistAsync(me, c.Id, ct);
                break;

            // ── Kontrol listesi turları ──
            case DeleteChecklistRunCommand c:
                Need(me, Permission.Checklists); Branch(me, await RunBranchAsync(c.RunId, ct));
                break;
            case StartChecklistRunCommand c:
                Need(me, Staff); Branch(me, c.BranchId);
                break;
            case CheckChecklistItemCommand c:
                Need(me, Staff); Branch(me, await RunBranchAsync(c.RunId, ct));
                break;
            case CommentChecklistItemCommand c:
                Need(me, Staff); Branch(me, await RunBranchAsync(c.RunId, ct));
                break;
            case CorrectReadingCommand c:
                Need(me, Staff); Branch(me, await RunBranchAsync(c.RunId, ct));
                break;
            case LogbookQuery q:   // denetim geldiğinde yönetici yoksa kıdemli gösterebilsin
                Need(me, Permission.Hygiene); Branch(me, q.BranchId);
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
                Need(me, Staff); await NoteAsync(me, c.Id, ct);
                break;
            case ResolveShiftNoteCommand c:
                Need(me, Staff); await NoteAsync(me, c.Id, ct);
                break;
            case ReadShiftNotesCommand c:
                Need(me, Staff); Branch(me, c.BranchId);
                break;
            case NoteSubjectsQuery q:
                Need(me, Staff); Branch(me, q.BranchId);
                break;
            case DaySummaryQuery q:   // geç gelenleri adıyla gösterir: personele kapalı
                Panel(me); Branch(me, q.BranchId);
                break;

            // ── Duyurular ──
            case CreateAnnouncementCommand c:
                Need(me, Permission.Announcements); BranchRequired(me, c.BranchId);
                break;
            case ListAnnouncementsQuery q:
                Need(me, Permission.Announcements); BranchRequired(me, q.BranchId);
                break;
            case AnnouncementAudienceQuery q:
                Need(me, Permission.Announcements); BranchRequired(me, q.BranchId);
                break;
            case AnnouncementReadersQuery q:
            {
                Need(me, Permission.Announcements);
                var a = await _db.Announcements.Where(x => x.Id == q.Id).Select(x => new { x.BranchId }).FirstOrDefaultAsync(ct);
                if (a is not null) BranchRequired(me, a.BranchId);
                break;
            }
            case UpdateAnnouncementCommand c:
                Need(me, Permission.Announcements); await AnnouncementAsync(me, c.Id, ct);
                break;
            case DeleteAnnouncementCommand c:
                Need(me, Permission.Announcements); await AnnouncementAsync(me, c.Id, ct);
                break;
            case GetAnnouncementQuery q:
            {
                Need(me, Staff);
                var a = await _db.Announcements.Where(x => x.Id == q.Id).Select(x => new { x.BranchId, x.TargetRole, x.WorkDay,
                    Mine = x.Recipients.Any(r => r.UserId == me.UserId) }).FirstOrDefaultAsync(ct);
                if (a is null) break;
                Branch(me, a.BranchId); // null = tüm şubeler, herkese açık
                if (a.TargetRole is { } target && target != me.Role && !me.Can(Permission.Announcements)) throw Denied();
                if (a.WorkDay is not null && !a.Mine && !me.Can(Permission.Announcements)) throw Denied();
                break;
            }

            // ── Fotoğraflar: bağlı olduğu kayda erişebilen erişir ──
            case CreateUploadUrlCommand c:
                Need(me, Staff); await AttachmentAsync(me, c.OwnerType, c.OwnerId, true, ct);
                break;
            case ConfirmAttachmentCommand c:
                Need(me, Staff); await AttachmentAsync(me, c.OwnerType, c.OwnerId, true, ct);
                break;
            case ListAttachmentsQuery q:
                Need(me, Staff); await AttachmentAsync(me, q.OwnerType, q.OwnerId, false, ct);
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

    // İş, rolün izinlerinden birine bağlıdır (birden fazlası verilirse biri yeter).
    private static void Need(AccessScope me, Permission any)
    {
        if (!me.Can(any)) throw Denied();
    }

    // Panelin ortak listeleri (şubeler, ekip, günün vardiyaları): panele giren herkes, kendi şubesinde.
    private static void Panel(AccessScope me)
    {
        if (me.Permissions == Permission.None) throw Denied();
    }

    // Bordro: yöneticiye sahip kişi kişi kapatabilir.
    private static void Payroll(AccessScope me)
    {
        if (!me.SeesPay) throw new ForbiddenAccessException("Ücret ve bordro sana kapalı. İşletme sahibi açabilir.");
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

    // Saat ve ücret: kendisi ya da üstü. Aynı şubedeki başka yöneticinin ve eğitmenin ücretini sahip görür.
    private async Task PayAsync(AccessScope me, Guid userId, CancellationToken ct)
    {
        if (me.IsOwner || await me.PayUserIds(_db).AnyAsync(id => id == userId, ct)) return;
        await PersonAsync(me, userId, ct);
        throw new ForbiddenAccessException("Bu kişinin saat ve ücretini yalnızca işletme sahibi görebilir.");
    }

    // Hesap bütün şubelerde birden açılır ve kapanır: başka şubede de çalışan kişiye sahip karar verir.
    private async Task OnlyMyBranchesAsync(AccessScope me, Guid userId, CancellationToken ct)
    {
        var mine = me.BranchIds;
        if (!me.IsOwner && await _db.UserBranches.AnyAsync(ub => ub.UserId == userId && !mine.Contains(ub.BranchId), ct))
            throw new ForbiddenAccessException("Bu kişi başka bir şubede de çalışıyor. Hesabını yalnızca işletme sahibi kapatıp açabilir.");
    }

    private async Task DocumentOwnerAsync(AccessScope me, Guid documentId, CancellationToken ct)
    {
        var user = await _db.StaffDocuments.Where(d => d.Id == documentId).Select(d => (Guid?)d.UserId).FirstOrDefaultAsync(ct);
        if (user is { } u) await SubordinateAsync(me, u, ct);
    }

    private async Task FileAccessAsync(AccessScope me, Guid userId, CancellationToken ct)
    {
        if (me.IsOwner || (me.Can(Permission.Documents) && await me.SubordinateIds(_db).AnyAsync(id => id == userId, ct))) return;
        throw new KeyNotFoundException("Dosya bulunamadı.");
    }

    private async Task ListOwnerAsync(AccessScope me, Guid listId, CancellationToken ct)
    {
        var user = await _db.StaffLists.Where(l => l.Id == listId).Select(l => (Guid?)l.UserId).FirstOrDefaultAsync(ct);
        if (user is { } u) await SubordinateAsync(me, u, ct);
    }

    private async Task StepOwnerAsync(AccessScope me, Guid stepId, CancellationToken ct)
    {
        var user = await _db.StaffListSteps.Where(x => x.Id == stepId).Select(x => (Guid?)x.StaffList.UserId).FirstOrDefaultAsync(ct);
        if (user is { } u) await SubordinateAsync(me, u, ct);
    }

    // İzin kararı ve iptali: yalnız kişinin üstü.
    private async Task TimeOffOwnerAsync(AccessScope me, Guid requestId, CancellationToken ct)
    {
        var user = await _db.TimeOffRequests.Where(x => x.Id == requestId).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync(ct);
        if (user is { } u) await SubordinateAsync(me, u, ct);
    }

    private async Task SubordinateAsync(AccessScope me, Guid userId, CancellationToken ct)
    {
        if (me.IsOwner || await me.SubordinateIds(_db).AnyAsync(id => id == userId, ct)) return;
        if (userId == me.UserId)
            throw new ForbiddenAccessException("Kendi kaydın için karar veremezsin; işletme sahibi karar verir.");
        await PersonAsync(me, userId, ct);
        throw new ForbiddenAccessException("Bu kişi için yalnızca işletme sahibi karar verebilir.");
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

    private Task<Guid> BreakRecordAsync(Guid breakId, CancellationToken ct)
        => _db.ClockBreaks.Where(b => b.Id == breakId).Select(b => b.TimeClockId).FirstOrDefaultAsync(ct);

    private async Task ClockRecordAsync(AccessScope me, Guid id, CancellationToken ct, bool ownToo = false)
    {
        // Reddedilen kayıt da süzülür: süzgeç gizlerse yetki denetimi atlanırdı.
        var t = await _db.TimeClocks.IgnoreQueryFilters([TimeClock.RejectedFilter]).Where(x => x.Id == id).Select(x => new { x.BranchId, x.UserId }).FirstOrDefaultAsync(ct);
        if (t is null) return;
        Branch(me, t.BranchId);
        if (!ownToo || t.UserId != me.UserId) await SubordinateAsync(me, t.UserId, ct);
    }

    // Personel yalnız kendisine, pozisyonuna ya da kimseye atanmamış görevi taşıyabilir.
    private async Task TaskAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var t = await _db.Tasks.Where(x => x.Id == id)
            .Select(x => new { x.BranchId, x.AssignedUserId, x.AssignedPositionId }).FirstOrDefaultAsync(ct);
        if (t is null || t.AssignedUserId == me.UserId) return;
        Branch(me, t.BranchId);
        if (me.Can(Permission.Tasks) || (t.AssignedUserId is null && t.AssignedPositionId is null)) return;
        if (t.AssignedUserId is null && t.AssignedPositionId is { } pos
            && await _db.Users.AnyAsync(u => u.Id == me.UserId && u.PositionId == pos, ct)) return;
        throw new ForbiddenAccessException("Bu görev sana atanmamış.");
    }

    private async Task AttachmentAsync(AccessScope me, AttachmentOwnerType type, Guid ownerId, bool write, CancellationToken ct)
    {
        if (type == AttachmentOwnerType.Task) await TaskAsync(me, ownerId, ct);
        else if (type == AttachmentOwnerType.TrainingCard)
        {
            if (write) { Need(me, Permission.TrainingCards); await TrainingCardAsync(me, ownerId, ct); }
            else Branch(me, await _db.TrainingCards.Where(c => c.Id == ownerId).Select(c => c.BranchId).FirstOrDefaultAsync(ct));
        }
        else
            Branch(me, await _db.ChecklistRuns.Where(r => r.Items.Any(i => i.Id == ownerId))
                .Select(r => (Guid?)r.BranchId).FirstOrDefaultAsync(ct));
    }

    private async Task ChecklistAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var list = await _db.Checklists.Where(c => c.Id == id).Select(c => new { c.BranchId }).FirstOrDefaultAsync(ct);
        if (list is not null) await ChecklistBranchAsync(me, list.BranchId, ct);
    }

    private Task ChecklistBranchAsync(AccessScope me, Guid? branchId, CancellationToken ct)
        => SharedBranchAsync(me, branchId, "listesini", "liste", ct);

    private async Task SharedBranchAsync(AccessScope me, Guid? branchId, string its, string one, CancellationToken ct)
    {
        Branch(me, branchId);
        if (branchId is null && !await me.CoversAllAsync(_db, ct))
            throw new ForbiddenAccessException(
                $"Bütün şubelerin {its} yalnız işletme sahibi değiştirebilir. Kendi şuben için ayrı {one} oluşturabilirsin.");
    }

    private async Task TipPoolAsync(AccessScope me, Guid id, CancellationToken ct)
        => Branch(me, await _db.TipPools.Where(p => p.Id == id).Select(p => (Guid?)p.BranchId).FirstOrDefaultAsync(ct));

    private async Task StockItemAsync(AccessScope me, Guid id, CancellationToken ct)
        => Branch(me, await _db.StockItems.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct));

    private async Task StockOrderAsync(AccessScope me, Guid id, CancellationToken ct)
        => Branch(me, await _db.StockOrders.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct));

    private async Task TrainingCardAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var card = await _db.TrainingCards.Where(c => c.Id == id).Select(c => new { c.BranchId }).FirstOrDefaultAsync(ct);
        if (card is not null) await SharedBranchAsync(me, card.BranchId, "kartını", "kart", ct);
    }

    // "Gösterdim, yaptı": kişinin yöneticisi/kıdemlisi ya da aynı şubede o işi bilen arkadaşı. Kimse kendini onaylamaz.
    // Arkadaşı yalnız "hazırım" diyeni onaylar; onayı yalnız yönetici ve kıdemli geri alır.
    private async Task TrainAsync(AccessScope me, ApproveTrainingCommand c, CancellationToken ct)
    {
        if (!await _db.Users.AnyAsync(u => u.Id == c.UserId, ct)) return;
        if (me.Can(Permission.Training) && await me.TraineeIds(_db).AnyAsync(id => id == c.UserId, ct)) return;
        if (c.UserId == me.UserId) throw new ForbiddenAccessException("Kendi öğrendiğini sen onaylayamazsın; gösterdiğin kişi onaylar.");
        await PersonAsync(me, c.UserId, ct);
        var progress = _db.TrainingProgresses.Where(p => p.CardId == c.CardId);
        if (c.Approved && await progress.AnyAsync(p => p.UserId == me.UserId && p.ApprovedAt != null, ct)
            && await progress.AnyAsync(p => p.UserId == c.UserId && p.ReadyAt != null, ct)) return;
        throw new ForbiddenAccessException("Bu işi yalnız yöneticin, eğitmen, kıdemli ya da işi bilen bir arkadaşın onaylayabilir.");
    }

    private async Task NoteAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var n = await _db.ShiftNotes.Where(x => x.Id == id)
            .Select(x => new { x.BranchId, x.ManagersOnly, x.CreatedByUserId }).FirstOrDefaultAsync(ct);
        if (n is null) return;
        Branch(me, n.BranchId);
        if (n.ManagersOnly && n.CreatedByUserId != me.UserId && !me.Can(Permission.ManagerNotes))
            throw new ForbiddenAccessException("Bu not yalnız yöneticilere açık.");
    }

    private async Task AnnouncementAsync(AccessScope me, Guid id, CancellationToken ct)
    {
        var a = await _db.Announcements.Where(x => x.Id == id).Select(x => new { x.BranchId, x.CreatedByUserId }).FirstOrDefaultAsync(ct);
        if (a is null) return;
        BranchRequired(me, a.BranchId);
        if (!AnnouncementRules.CanEdit(me, a.BranchId, a.CreatedByUserId))
            throw new ForbiddenAccessException("Duyuruyu yazan kişi, yönetici ya da işletme sahibi değiştirebilir.");
    }

    private Task<Guid?> ShiftBranchAsync(Guid id, CancellationToken ct)
        => _db.Shifts.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct);

    private Task<Guid?> TemplateBranchAsync(Guid id, CancellationToken ct)
        => _db.ScheduleTemplates.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct);

    // Teşekkür alt kademeye gider: şubenin ekibine ya da son günlerde o şubede çalışmış kişiye.
    private async Task ThankAsync(AccessScope me, Guid userId, Guid branchId, CancellationToken ct)
    {
        if (!await _db.Users.AnyAsync(u => u.Id == userId, ct)) return;
        var since = BusinessTime.Now().AddDays(-40);
        var limit = me.IsOwner ? Owner : Manager; // PulseWeek'in listesiyle aynı sınır
        var ok = userId != me.UserId
            && !await _db.UserRoles.AnyAsync(r => r.UserId == userId && r.Role.Type <= limit, ct)
            && (await _db.UserBranches.AnyAsync(b => b.UserId == userId && b.BranchId == branchId, ct)
                || await _db.TimeClocks.AnyAsync(t => t.UserId == userId && t.BranchId == branchId && t.CheckInTime >= since, ct));
        if (!ok) throw new ForbiddenAccessException("Bu kişiye bu şubeden teşekkür gönderemezsin.");
    }

    private Task<Guid?> RunBranchAsync(Guid id, CancellationToken ct)
        => _db.ChecklistRuns.Where(x => x.Id == id).Select(x => (Guid?)x.BranchId).FirstOrDefaultAsync(ct);
}
