using Microsoft.EntityFrameworkCore;
using Shift.Domain.Entities;

namespace Shift.Application.Common.Interfaces;

public interface IShiftDbContext
{
    DbSet<Tenant> Tenants { get; }
    DbSet<Branch> Branches { get; }
    DbSet<Position> Positions { get; }
    DbSet<Shift.Domain.Entities.Shift> Shifts { get; }
    DbSet<Availability> Availabilities { get; }
    DbSet<TimeOffRequest> TimeOffRequests { get; }
    DbSet<LeaveEntry> LeaveEntries { get; }
    DbSet<PayItem> PayItems { get; }
    DbSet<Expense> Expenses { get; }
    DbSet<TimesheetApproval> TimesheetApprovals { get; }
    DbSet<Notification> Notifications { get; }
    DbSet<TimeClock> TimeClocks { get; }
    DbSet<ClockBreak> ClockBreaks { get; }
    DbSet<TimeClockChange> TimeClockChanges { get; }
    DbSet<BreakType> BreakTypes { get; }
    DbSet<ClockScreen> ClockScreens { get; }
    DbSet<OvertimeSettings> OvertimeSettings { get; }
    DbSet<OvertimeRecord> OvertimeRecords { get; }
    DbSet<OvertimeApproval> OvertimeApprovals { get; }
    DbSet<LaborRuleReason> LaborRuleReasons { get; }
    DbSet<ScheduleTemplate> ScheduleTemplates { get; }
    DbSet<ScheduleTemplateItem> ScheduleTemplateItems { get; }
    DbSet<PushSubscription> PushSubscriptions { get; }
    DbSet<ShiftTrade> ShiftTrades { get; }
    DbSet<CoverRequest> CoverRequests { get; }
    DbSet<CoverOffer> CoverOffers { get; }
    DbSet<TaskItem> Tasks { get; }
    DbSet<FavoriteTask> FavoriteTasks { get; }
    DbSet<DayClose> DayCloses { get; }
    DbSet<PayrollLayout> PayrollLayouts { get; }
    DbSet<Checklist> Checklists { get; }
    DbSet<ChecklistItem> ChecklistItems { get; }
    DbSet<ChecklistRun> ChecklistRuns { get; }
    DbSet<ChecklistRunItem> ChecklistRunItems { get; }
    DbSet<ChecklistReading> ChecklistReadings { get; }
    DbSet<ShiftNote> ShiftNotes { get; }
    DbSet<ShiftNoteRead> ShiftNoteReads { get; }
    DbSet<ShiftPulse> ShiftPulses { get; }
    DbSet<ShiftThanks> ShiftThanks { get; }
    DbSet<TrainingCard> TrainingCards { get; }
    DbSet<TrainingProgress> TrainingProgresses { get; }
    DbSet<DocumentType> DocumentTypes { get; }
    DbSet<StaffDocument> StaffDocuments { get; }
    DbSet<DocumentFile> DocumentFiles { get; }
    DbSet<StaffListTemplateItem> StaffListTemplateItems { get; }
    DbSet<StaffList> StaffLists { get; }
    DbSet<StaffListStep> StaffListSteps { get; }
    DbSet<TipPool> TipPools { get; }
    DbSet<TipShare> TipShares { get; }
    DbSet<Supplier> Suppliers { get; }
    DbSet<StockItem> StockItems { get; }
    DbSet<StockMovement> StockMovements { get; }
    DbSet<StockOrder> StockOrders { get; }
    DbSet<StockOrderLine> StockOrderLines { get; }
    DbSet<Announcement> Announcements { get; }
    DbSet<AnnouncementRecipient> AnnouncementRecipients { get; }
    DbSet<Attachment> Attachments { get; }
    DbSet<User> Users { get; }
    DbSet<Role> Roles { get; }
    DbSet<CustomRole> CustomRoles { get; }
    DbSet<UserRole> UserRoles { get; }
    DbSet<UserBranch> UserBranches { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<ShiftSwap> ShiftSwaps { get; }
    DbSet<ShiftPoolSettings> ShiftPoolSettings { get; }
    DbSet<OneTimeToken> OneTimeTokens { get; }
    DbSet<ConsentRecord> ConsentRecords { get; }
    DbSet<SubscriptionEvent> SubscriptionEvents { get; }
    DbSet<TenantNote> TenantNotes { get; }
    DbSet<Feedback> Feedbacks { get; }
    DbSet<CardCode> CardCodes { get; }
    DbSet<PriceRequest> PriceRequests { get; }
    DbSet<DeletionRecord> DeletionRecords { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}