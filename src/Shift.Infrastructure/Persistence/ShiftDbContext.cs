using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Common;
using Shift.Domain.Entities;

namespace Shift.Infrastructure.Persistence;

public class ShiftDbContext : DbContext, IShiftDbContext
{
    private readonly ITenantProvider _tenantProvider;

    public ShiftDbContext(
        DbContextOptions<ShiftDbContext> options,
        ITenantProvider tenantProvider) : base(options)
    {
        _tenantProvider = tenantProvider;
    }

    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<Position> Positions => Set<Position>();
    public DbSet<Shift.Domain.Entities.Shift> Shifts => Set<Shift.Domain.Entities.Shift>();
    public DbSet<Availability> Availabilities => Set<Availability>();
    public DbSet<TimeOffRequest> TimeOffRequests => Set<TimeOffRequest>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<LeaveEntry> LeaveEntries => Set<LeaveEntry>();
    public DbSet<PayItem> PayItems => Set<PayItem>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<TimesheetApproval> TimesheetApprovals => Set<TimesheetApproval>();
    public DbSet<OvertimeSettings> OvertimeSettings => Set<OvertimeSettings>();
    public DbSet<OvertimeRecord> OvertimeRecords => Set<OvertimeRecord>();
    public DbSet<OvertimeApproval> OvertimeApprovals => Set<OvertimeApproval>();
    public DbSet<LaborRuleReason> LaborRuleReasons => Set<LaborRuleReason>();
    public DbSet<ScheduleTemplate> ScheduleTemplates => Set<ScheduleTemplate>();
    public DbSet<ScheduleTemplateItem> ScheduleTemplateItems => Set<ScheduleTemplateItem>();
    public DbSet<PushSubscription> PushSubscriptions => Set<PushSubscription>();
    public DbSet<ShiftTrade> ShiftTrades => Set<ShiftTrade>();
    public DbSet<CoverRequest> CoverRequests => Set<CoverRequest>();
    public DbSet<CoverOffer> CoverOffers => Set<CoverOffer>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();
    public DbSet<FavoriteTask> FavoriteTasks => Set<FavoriteTask>();
    public DbSet<DayClose> DayCloses => Set<DayClose>();
    public DbSet<PayrollLayout> PayrollLayouts => Set<PayrollLayout>();
    public DbSet<Checklist> Checklists => Set<Checklist>();
    public DbSet<ChecklistItem> ChecklistItems => Set<ChecklistItem>();
    public DbSet<ChecklistRun> ChecklistRuns => Set<ChecklistRun>();
    public DbSet<ChecklistRunItem> ChecklistRunItems => Set<ChecklistRunItem>();
    public DbSet<ChecklistReading> ChecklistReadings => Set<ChecklistReading>();
    public DbSet<ShiftNote> ShiftNotes => Set<ShiftNote>();
    public DbSet<ShiftNoteRead> ShiftNoteReads => Set<ShiftNoteRead>();
    public DbSet<ShiftPulse> ShiftPulses => Set<ShiftPulse>();
    public DbSet<ShiftThanks> ShiftThanks => Set<ShiftThanks>();
    public DbSet<Supplier> Suppliers => Set<Supplier>();
    public DbSet<StockItem> StockItems => Set<StockItem>();
    public DbSet<StockMovement> StockMovements => Set<StockMovement>();
    public DbSet<StockOrder> StockOrders => Set<StockOrder>();
    public DbSet<StockOrderLine> StockOrderLines => Set<StockOrderLine>();
    public DbSet<TrainingCard> TrainingCards => Set<TrainingCard>();
    public DbSet<TrainingProgress> TrainingProgresses => Set<TrainingProgress>();
    public DbSet<DocumentType> DocumentTypes => Set<DocumentType>();
    public DbSet<StaffDocument> StaffDocuments => Set<StaffDocument>();
    public DbSet<DocumentFile> DocumentFiles => Set<DocumentFile>();
    public DbSet<StaffListTemplateItem> StaffListTemplateItems => Set<StaffListTemplateItem>();
    public DbSet<StaffList> StaffLists => Set<StaffList>();
    public DbSet<StaffListStep> StaffListSteps => Set<StaffListStep>();
    public DbSet<TipPool> TipPools => Set<TipPool>();
    public DbSet<TipShare> TipShares => Set<TipShare>();
    public DbSet<Announcement> Announcements => Set<Announcement>();
    public DbSet<AnnouncementRecipient> AnnouncementRecipients => Set<AnnouncementRecipient>();
    public DbSet<Attachment> Attachments => Set<Attachment>();
    public DbSet<TimeClock> TimeClocks => Set<TimeClock>();
    public DbSet<ClockBreak> ClockBreaks => Set<ClockBreak>();
    public DbSet<TimeClockChange> TimeClockChanges => Set<TimeClockChange>();
    public DbSet<BreakType> BreakTypes => Set<BreakType>();
    public DbSet<ClockScreen> ClockScreens => Set<ClockScreen>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<CustomRole> CustomRoles => Set<CustomRole>();
    public DbSet<UserBranch> UserBranches => Set<UserBranch>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<ShiftSwap> ShiftSwaps => Set<ShiftSwap>();
    public DbSet<ShiftPoolSettings> ShiftPoolSettings => Set<ShiftPoolSettings>();
    public DbSet<OneTimeToken> OneTimeTokens => Set<OneTimeToken>();
    public DbSet<ConsentRecord> ConsentRecords => Set<ConsentRecord>();
    public DbSet<SubscriptionEvent> SubscriptionEvents => Set<SubscriptionEvent>();
    public DbSet<TenantNote> TenantNotes => Set<TenantNote>();
    public DbSet<Feedback> Feedbacks => Set<Feedback>();
    public DbSet<CardCode> CardCodes => Set<CardCode>();
    public DbSet<PriceRequest> PriceRequests => Set<PriceRequest>();
    public DbSet<DeletionRecord> DeletionRecords => Set<DeletionRecord>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // ── Branch (Şube) ──
        // Tenant -> Branches ilişkisi: bir şube bir işletmeye aittir
        modelBuilder.Entity<Branch>()
            .HasOne(b => b.Tenant)
            .WithMany(t => t.Branches)
            .HasForeignKey(b => b.TenantId)
            .OnDelete(DeleteBehavior.Cascade);

        // Aynı işletmede iki şube aynı ada sahip olamaz
        modelBuilder.Entity<Branch>()
            .HasIndex(b => new { b.TenantId, b.Name })
            .IsUnique();

        // Branch tenant'a ait -> global tenant filtresi (izolasyon)
        modelBuilder.Entity<Branch>().HasQueryFilter(
            b => b.TenantId == _tenantProvider.GetTenantId());

        // ── Position (Pozisyon) ──
        // Aynı işletmede iki pozisyon aynı ada sahip olamaz
        modelBuilder.Entity<Position>()
            .HasIndex(p => new { p.TenantId, p.Name })
            .IsUnique();

        // Para alanı: decimal precision/scale belirt (numeric(10,2))
        // 10 basamak toplam, 2'si ondalık → 99.999.999,99'a kadar saat ücreti
        modelBuilder.Entity<Position>()
            .Property(p => p.HourlyRate)
            .HasPrecision(10, 2);

        // Position tenant'a ait -> global filtre
        modelBuilder.Entity<Position>().HasQueryFilter(
            p => p.TenantId == _tenantProvider.GetTenantId());

        // User -> Position (birincil pozisyon): bordro ücreti buradan gelir.
        // Pozisyon silinirse personel pozisyonsuz kalsın (SetNull), personel SİLİNMESİN.
        // FK nullable olduğu için SetNull doğru davranış.
        modelBuilder.Entity<User>()
            .HasOne(u => u.Position)
            .WithMany()
            .HasForeignKey(u => u.PositionId)
            .OnDelete(DeleteBehavior.SetNull);

        // ── Shift (Vardiya) ──
        // Branch -> Shifts: vardiya bir şubeye ait. Şube silinmesi vardiyayı silmesin.
        modelBuilder.Entity<Shift.Domain.Entities.Shift>()
            .HasOne(s => s.Branch)
            .WithMany()
            .HasForeignKey(s => s.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        // User -> Shifts: atanan personel. Personel silinirse vardiya
        // "açık vardiya"ya döner (UserId null olur), kayıt korunur.
        modelBuilder.Entity<Shift.Domain.Entities.Shift>()
            .HasOne(s => s.User)
            .WithMany()
            .HasForeignKey(s => s.UserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Position -> Shifts: pozisyon silinmesi vardiyayı silmesin.
        modelBuilder.Entity<Shift.Domain.Entities.Shift>()
            .HasOne(s => s.Position)
            .WithMany()
            .HasForeignKey(s => s.PositionId)
            .OnDelete(DeleteBehavior.Restrict);

        // Takvim sorgularını hızlandır: şube + zaman aralığı sık sorgulanacak
        modelBuilder.Entity<Shift.Domain.Entities.Shift>()
            .HasIndex(s => new { s.BranchId, s.StartTime });

        // Shift tenant'a ait -> global filtre
        modelBuilder.Entity<Shift.Domain.Entities.Shift>().HasQueryFilter(
            s => s.TenantId == _tenantProvider.GetTenantId());

        // ── Availability (Müsaitlik) ──
        // User -> Availabilities: bir personelin birden çok müsaitlik kaydı olabilir.
        // Personel silinirse müsaitlik kayıtları da gitsin (Cascade).
        modelBuilder.Entity<Availability>()
            .HasOne(a => a.User)
            .WithMany()
            .HasForeignKey(a => a.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Sorgu hızı: bir personelin belirli gündeki müsaitliğini ararken kullanılır.
        modelBuilder.Entity<Availability>()
            .HasIndex(a => new { a.UserId, a.DayOfWeek });

        // Availability tenant'a ait -> global filtre (tenant izolasyonu)
        modelBuilder.Entity<Availability>().HasQueryFilter(
            a => a.TenantId == _tenantProvider.GetTenantId());

        // ── TimeOffRequest (İzin) ──
        // İKİ ayrı User ilişkisi var, ikisi de Users tablosuna bakar:
        //   1) User          = talebi oluşturan personel
        //   2) DecidedByUser = kararı veren yönetici (nullable, karar öncesi boş)
        // EF'e ikisini AÇIKÇA ayırmamız şart, yoksa tek ilişki sanıp karıştırır.
        // İkisi de Restrict: kullanıcı silinince izin geçmişi (audit) uçmasın.
        modelBuilder.Entity<TimeOffRequest>()
            .HasOne(t => t.User)
            .WithMany()
            .HasForeignKey(t => t.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<TimeOffRequest>()
            .HasOne(t => t.DecidedByUser)
            .WithMany()
            .HasForeignKey(t => t.DecidedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Sorgu hızı: "bu personelin izinleri" ve "bekleyen talepler" sık sorgulanır.
        modelBuilder.Entity<TimeOffRequest>()
            .HasIndex(t => new { t.UserId, t.Status });

        // TimeOffRequest tenant'a ait -> global filtre (tenant izolasyonu)
        modelBuilder.Entity<TimeOffRequest>().HasQueryFilter(
            t => t.TenantId == _tenantProvider.GetTenantId());

        // Notification tenant'a ait -> global filtre
        modelBuilder.Entity<Notification>().HasQueryFilter(
            n => n.TenantId == _tenantProvider.GetTenantId());

        // ── Ay sonu: izin defteri, avans/kesinti, puantaj onayı ──
        modelBuilder.Entity<TimeOffRequest>().Property(t => t.DeductedDays).HasPrecision(5, 1);
        modelBuilder.Entity<LeaveEntry>(e =>
        {
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.Property(x => x.Days).HasPrecision(5, 1);
            e.Property(x => x.Note).HasMaxLength(200);
            e.HasIndex(x => x.UserId);
            // Kişi başına tek açılış bakiyesi.
            e.HasIndex(x => x.UserId, "IX_LeaveEntries_OneOpeningPerUser").IsUnique().HasFilter("\"Kind\" = 0");
            e.HasQueryFilter(x => x.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<PayItem>(e =>
        {
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.Property(x => x.Amount).HasPrecision(10, 2);
            e.Property(x => x.Note).HasMaxLength(200);
            e.Property(x => x.Title).HasMaxLength(60);
            e.Property(x => x.DecisionNote).HasMaxLength(200);
            e.HasIndex(x => new { x.TenantId, x.Month });
            e.HasIndex(x => new { x.UserId, x.Month });
            e.HasQueryFilter(x => x.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<Expense>(e =>
        {
            e.HasOne(x => x.Branch).WithMany().HasForeignKey(x => x.BranchId).OnDelete(DeleteBehavior.Restrict);
            e.Property(x => x.Title).HasMaxLength(80);
            e.Property(x => x.Amount).HasPrecision(10, 2);
            e.Property(x => x.Note).HasMaxLength(200);
            e.HasIndex(x => new { x.TenantId, x.SpentOn });
            e.HasQueryFilter(x => x.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<TimesheetApproval>(e =>
        {
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.Property(x => x.Fingerprint).HasMaxLength(64);
            e.Property(x => x.TotalHours).HasPrecision(7, 2);
            e.Property(x => x.Note).HasMaxLength(500);
            e.HasIndex(x => new { x.UserId, x.Month, x.SentAt });
            e.HasQueryFilter(x => x.TenantId == _tenantProvider.GetTenantId());
        });

        // ── OvertimeSettings (Mesai Ayarları) ──
        // Tenant başına TEK kayıt olmalı → TenantId üzerinde unique index.
        // Bu, "bir işletmenin bir çarpan seti vardır" kuralını DB seviyesinde garantiler.
        modelBuilder.Entity<OvertimeSettings>()
            .HasIndex(o => o.TenantId)
            .IsUnique();

        // ── OvertimeApproval (haftalık fazla mesai onayı) ──
        // Aynı personel + hafta için tek onay. Tenant filtresi: izolasyon.
        modelBuilder.Entity<OvertimeApproval>()
            .HasIndex(a => new { a.TenantId, a.UserId, a.WeekStart })
            .IsUnique();
        modelBuilder.Entity<OvertimeApproval>().HasQueryFilter(
            a => a.TenantId == _tenantProvider.GetTenantId());
        // ── LaborRuleReason (kanun uyarısına rağmen yayınlama gerekçesi) ──
        modelBuilder.Entity<LaborRuleReason>().HasIndex(r => new { r.TenantId, r.UserId, r.Period });
        modelBuilder.Entity<LaborRuleReason>().Property(r => r.Message).HasMaxLength(400);
        modelBuilder.Entity<LaborRuleReason>().Property(r => r.Reason).HasMaxLength(300);
        modelBuilder.Entity<LaborRuleReason>().Property(r => r.Value).HasPrecision(8, 2);
        modelBuilder.Entity<LaborRuleReason>().HasQueryFilter(
            r => r.TenantId == _tenantProvider.GetTenantId());

        // ── ScheduleTemplate (kayıtlı hafta düzeni) ──
        modelBuilder.Entity<ScheduleTemplate>().HasIndex(t => new { t.TenantId, t.BranchId });
        modelBuilder.Entity<ScheduleTemplate>().Property(t => t.Name).HasMaxLength(60);
        modelBuilder.Entity<ScheduleTemplate>().HasMany(t => t.Items).WithOne()
            .HasForeignKey(i => i.TemplateId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<ScheduleTemplate>().HasQueryFilter(t => t.TenantId == _tenantProvider.GetTenantId());
        modelBuilder.Entity<ScheduleTemplateItem>().HasQueryFilter(i => i.TenantId == _tenantProvider.GetTenantId());

        // ── ShiftTrade (personeller arası vardiya takası) ──
        modelBuilder.Entity<ShiftTrade>().HasIndex(t => new { t.TenantId, t.Status });
        modelBuilder.Entity<ShiftTrade>().HasIndex(t => t.RequesterUserId);
        modelBuilder.Entity<ShiftTrade>().HasIndex(t => t.TargetUserId);
        modelBuilder.Entity<ShiftTrade>().Property(t => t.Note).HasMaxLength(300);
        modelBuilder.Entity<ShiftTrade>().HasQueryFilter(
            t => t.TenantId == _tenantProvider.GetTenantId());

        // ── CoverRequest / CoverOffer (yerine kişi arama; vardiya silinince birlikte gider) ──
        modelBuilder.Entity<CoverRequest>().HasIndex(r => new { r.TenantId, r.Status });
        modelBuilder.Entity<CoverRequest>().Property(r => r.Note).HasMaxLength(200);
        modelBuilder.Entity<CoverRequest>().HasOne(r => r.Shift).WithMany().HasForeignKey(r => r.ShiftId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<CoverRequest>().HasMany(r => r.Offers).WithOne(o => o.Request)
            .HasForeignKey(o => o.RequestId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<CoverOffer>().HasIndex(o => new { o.RequestId, o.UserId }).IsUnique();
        modelBuilder.Entity<CoverOffer>().HasIndex(o => new { o.UserId, o.Answer });
        modelBuilder.Entity<CoverRequest>().HasQueryFilter(r => r.TenantId == _tenantProvider.GetTenantId());
        modelBuilder.Entity<CoverOffer>().HasQueryFilter(o => o.TenantId == _tenantProvider.GetTenantId());

        // ── PushSubscription (web push cihaz aboneliği) ──
        modelBuilder.Entity<PushSubscription>().HasIndex(p => p.Endpoint).IsUnique();
        modelBuilder.Entity<PushSubscription>().HasIndex(p => p.UserId);
        modelBuilder.Entity<PushSubscription>().Property(p => p.Endpoint).HasMaxLength(1000);
        modelBuilder.Entity<PushSubscription>().HasQueryFilter(
            p => p.TenantId == _tenantProvider.GetTenantId());
        modelBuilder.Entity<User>()
            .Property(u => u.HourlyRateOverride).HasPrecision(10, 2);
        modelBuilder.Entity<OvertimeSettings>()
            .Property(o => o.AutoBreakAfterHours).HasPrecision(5, 2);

        // ── OvertimeRecord (Donmuş Mesai Kaydı / Bordro) ──
        // User -> OvertimeRecords: bir personelin çok dönem kaydı olur.
        // Restrict: personel silinse bile bordro geçmişi (audit) korunmalı.
        modelBuilder.Entity<OvertimeRecord>()
            .HasOne(o => o.User)
            .WithMany()
            .HasForeignKey(o => o.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Kapanışı yapan yönetici (audit). İKİNCİ User FK'si — TimeOffRequest'teki
        // DecidedByUser deseninin aynısı. EF'e açıkça ayrı ilişki olduğunu söylüyoruz.
        // Nullable (henüz kilitlenmemiş kayıtta boş). Restrict: yönetici silinse geçmiş durur.
        modelBuilder.Entity<OvertimeRecord>()
            .HasOne(o => o.LockedByUser)
            .WithMany()
            .HasForeignKey(o => o.LockedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Kilidi açan yönetici (audit). ÜÇÜNCÜ User FK'si. Aynı desen, Restrict.
        modelBuilder.Entity<OvertimeRecord>()
            .HasOne(o => o.UnlockedByUser)
            .WithMany()
            .HasForeignKey(o => o.UnlockedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Aynı personele aynı dönem İKİ kez kapatılamaz → (UserId, PeriodStart, PeriodEnd)
        // unique. Bu, "Haziran'ı yanlışlıkla iki kez dondurma" hatasını DB'de engeller.
        modelBuilder.Entity<OvertimeRecord>()
            .HasIndex(o => new { o.UserId, o.PeriodStart, o.PeriodEnd })
            .IsUnique();

        // Saat ve para alanları decimal precision. Saatler numeric(7,2) (haftalarca
        // toplam saat 999,99'u aşmaz ama bordro güvenli olsun diye 7 basamak).
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.TotalHours).HasPrecision(7, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.NormalHours).HasPrecision(7, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.OvertimeHours).HasPrecision(7, 2);
        // Ücret alanları para hassasiyeti: numeric(10,2) (Position.HourlyRate ile aynı).
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.AppliedHourlyRate).HasPrecision(10, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.OvertimeMultiplier).HasPrecision(5, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.NightPremium).HasPrecision(12, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.WeekendPremium).HasPrecision(12, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.HolidayPremium).HasPrecision(12, 2);
        modelBuilder.Entity<OvertimeRecord>().Property(o => o.GrossAmount).HasPrecision(12, 2);

        // ── Haftalık kırılım → jsonb kolonu (OwnsMany + ToJson) ──
        // Weeks listesi ayrı tabloya AÇILMAZ; tek bir jsonb kolonunda gömülü durur.
        // Owned type: kendi kimliği yok, OvertimeRecord ile yaşar/ölür. Sorgulanmayan,
        // hep birlikte okunan, değişmeyen snapshot için ideal (ayrı tablo + join yükü yok).
        modelBuilder.Entity<OvertimeRecord>()
            .OwnsMany(o => o.Weeks, b =>
            {
                b.ToJson();
                // jsonb içindeki decimal'ler de precision alır (PostgreSQL number serialize).
                b.Property(w => w.TotalHours).HasPrecision(7, 2);
                b.Property(w => w.NormalHours).HasPrecision(7, 2);
                b.Property(w => w.OvertimeHours).HasPrecision(7, 2);
            });

        // OvertimeRecord tenant'a ait -> global filtre (tenant izolasyonu)
        modelBuilder.Entity<OvertimeRecord>().HasQueryFilter(
            o => o.TenantId == _tenantProvider.GetTenantId());

        // Tüm çarpan/oran alanları para hassasiyetinde decimal.
        // numeric(5,2) → 999,99'a kadar çarpan (1.5, 2.0 gibi) fazlasıyla yeter.
        modelBuilder.Entity<OvertimeSettings>()
            .Property(o => o.WeeklyOvertimeThresholdHours).HasPrecision(5, 2);
        modelBuilder.Entity<OvertimeSettings>()
            .Property(o => o.OvertimeMultiplier).HasPrecision(5, 2);
        modelBuilder.Entity<OvertimeSettings>()
            .Property(o => o.NightMultiplier).HasPrecision(5, 2);
        modelBuilder.Entity<OvertimeSettings>()
            .Property(o => o.WeekendMultiplier).HasPrecision(5, 2);
        modelBuilder.Entity<OvertimeSettings>()
            .Property(o => o.HolidayMultiplier).HasPrecision(5, 2);

        // OvertimeSettings tenant'a ait -> global filtre (tenant izolasyonu)
        modelBuilder.Entity<OvertimeSettings>().HasQueryFilter(
            o => o.TenantId == _tenantProvider.GetTenantId());

        // Sorgu hızı: "kullanıcının okunmamış bildirimleri" sık sorgulanır.
        modelBuilder.Entity<Notification>()
            .HasIndex(n => new { n.UserId, n.IsRead });

        // RelatedEntityId'ye FK YOK — bilinçli. Bildirim, işaret ettiği kayıt
        // (vardiya vb.) silinse bile durabilmeli (geçmiş bildirim anlamlı kalır). BranchId de öyle.

        // Notification tenant'a ait -> global filtre
        modelBuilder.Entity<Notification>().HasQueryFilter(
            n => n.TenantId == _tenantProvider.GetTenantId());

        // ── TimeClock (Giriş-Çıkış / Puantaj) ──
        // User -> TimeClocks: bir personelin çok puantaj kaydı olur.
        // Restrict: personel silinse bile puantaj geçmişi (audit/bordro) korunur.
        modelBuilder.Entity<TimeClock>()
            .HasOne(tc => tc.User)
            .WithMany()
            .HasForeignKey(tc => tc.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Branch -> TimeClocks: puantaj bir şubede gerçekleşir.
        // Restrict: şube silinse bile geçmiş puantaj korunur.
        modelBuilder.Entity<TimeClock>()
            .HasOne(tc => tc.Branch)
            .WithMany()
            .HasForeignKey(tc => tc.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        // Sorgu hızı: "bu personelin AÇIK kaydı var mı?" (CheckOutTime == null)
        // her ClockIn/ClockOut'ta sorgulanır → en kritik index.
        modelBuilder.Entity<TimeClock>()
            .HasIndex(tc => new { tc.UserId, tc.CheckOutTime });

        // Bir kişinin aynı anda TEK açık girişi olabilir (çift dokunuş, iki cihaz): son güvence DB'de.
        modelBuilder.Entity<TimeClock>()
            .HasIndex(tc => tc.UserId, "IX_TimeClocks_OneOpenPerUser")
            .IsUnique()
            .HasFilter("\"CheckOutTime\" IS NULL AND \"RejectedAt\" IS NULL");

        modelBuilder.Entity<TimeClock>(e =>
        {
            e.Property(tc => tc.RequestNote).HasMaxLength(200);
            e.Property(tc => tc.RejectNote).HasMaxLength(300);
            e.Property(tc => tc.LateLeaveNote).HasMaxLength(300);
            // İşletme izolasyonu + reddedilen giriş yok sayılır. İkincisini yalnız Puantaj listesi ve
            // kişi silme kaldırır: IgnoreQueryFilters([TimeClock.RejectedFilter]).
            e.HasQueryFilter("Tenant", tc => tc.TenantId == _tenantProvider.GetTenantId());
            e.HasQueryFilter(TimeClock.RejectedFilter, tc => tc.RejectedAt == null);
        });

        modelBuilder.Entity<ClockBreak>(e =>
        {
            e.HasOne<TimeClock>().WithMany(t => t.Breaks).HasForeignKey(b => b.TimeClockId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(b => b.TimeClockId);
            // Bir kayıtta tek bekleyen ya da süren mola: son güvence DB'de.
            e.HasIndex(b => b.TimeClockId, "IX_ClockBreaks_OneUnfinished")
                .IsUnique()
                .HasFilter("\"EndTime\" IS NULL AND \"RejectedAt\" IS NULL");
            e.HasIndex(b => b.UserId);
            e.Property(b => b.RequestNote).HasMaxLength(200);
            e.Property(b => b.RejectNote).HasMaxLength(300);
            e.Property(b => b.CorrectionNote).HasMaxLength(300);
            e.Property(b => b.TypeName).HasMaxLength(40);
            e.HasQueryFilter(b => b.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<TimeClockChange>(e =>
        {
            e.HasOne<TimeClock>().WithMany().HasForeignKey(c => c.TimeClockId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(c => c.TimeClockId);
            e.HasIndex(c => c.UserId);
            e.Property(c => c.Note).HasMaxLength(300);
            e.HasQueryFilter(c => c.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<BreakType>(e =>
        {
            e.HasIndex(t => t.TenantId);
            e.Property(t => t.Name).HasMaxLength(40);
            e.HasQueryFilter(t => t.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<ClockScreen>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(60);
            e.Property(s => s.TokenHash).HasMaxLength(100);
            e.HasIndex(s => s.TokenHash).IsUnique();
            e.HasOne(s => s.Branch).WithMany().HasForeignKey(s => s.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasQueryFilter(s => s.TenantId == _tenantProvider.GetTenantId());
        });

        // ── TaskItem (Kanban Görev) ──
        // Branch -> Tasks: görev bir şubeye ait. Şube silinse görev geçmişi uçmasın.
        modelBuilder.Entity<TaskItem>()
            .HasOne(t => t.Branch)
            .WithMany()
            .HasForeignKey(t => t.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        // Atanan personel: silinirse görev "havuza" döner (SetNull), görev korunur.
        modelBuilder.Entity<TaskItem>()
            .HasOne(t => t.AssignedUser)
            .WithMany()
            .HasForeignKey(t => t.AssignedUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Atanan pozisyon: silinirse atama kopar (SetNull), görev korunur.
        modelBuilder.Entity<TaskItem>()
            .HasOne(t => t.AssignedPosition)
            .WithMany()
            .HasForeignKey(t => t.AssignedPositionId)
            .OnDelete(DeleteBehavior.SetNull);

        // Oluşturan/atayan yönetici (audit). İKİNCİ User FK'si — TimeOffRequest deseni.
        // EF'e açıkça ayrı ilişki olduğunu söylüyoruz. SetNull: yönetici silinse görev durur.
        modelBuilder.Entity<TaskItem>()
            .HasOne(t => t.CreatedByUser)
            .WithMany()
            .HasForeignKey(t => t.CreatedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Tamamlayan personel (audit). ÜÇÜNCÜ User FK'si. Aynı desen, SetNull.
        modelBuilder.Entity<TaskItem>()
            .HasOne(t => t.CompletedByUser)
            .WithMany()
            .HasForeignKey(t => t.CompletedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Cevabı yazan personel. Aynı desen, SetNull.
        modelBuilder.Entity<TaskItem>()
            .HasOne(t => t.ReplyByUser)
            .WithMany()
            .HasForeignKey(t => t.ReplyByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Metin alanları için makul üst sınır (DB'de nvarchar/text boyutu).
        modelBuilder.Entity<TaskItem>().Property(t => t.Title).HasMaxLength(200);
        modelBuilder.Entity<TaskItem>().Property(t => t.Description).HasMaxLength(2000);
        modelBuilder.Entity<TaskItem>().Property(t => t.Reply).HasMaxLength(500);

        // Sorgu hızı: pano "şube + durum" ile sorgulanır (Yapılacak sütununu çek vb.).
        modelBuilder.Entity<TaskItem>()
            .HasIndex(t => new { t.BranchId, t.Status });

        // TaskItem tenant'a ait -> global filtre (tenant izolasyonu)
        modelBuilder.Entity<TaskItem>().HasQueryFilter(
            t => t.TenantId == _tenantProvider.GetTenantId());

        modelBuilder.Entity<FavoriteTask>(e =>
        {
            e.Property(f => f.Title).HasMaxLength(200);
            e.Property(f => f.Description).HasMaxLength(2000);
            e.HasOne(f => f.AssignedPosition).WithMany().HasForeignKey(f => f.AssignedPositionId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(f => f.TenantId);
            e.HasQueryFilter(f => f.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<User>().Property(u => u.PayrollCode).HasMaxLength(30);

        modelBuilder.Entity<PayrollLayout>(e =>
        {
            e.Property(l => l.Name).HasMaxLength(100);
            e.Property(l => l.HeaderKey).HasMaxLength(64);
            e.Property(l => l.Settings).HasColumnType("jsonb");
            e.HasIndex(l => new { l.TenantId, l.HeaderKey }).IsUnique();
            e.HasQueryFilter(l => l.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<DayClose>(e =>
        {
            e.Property(d => d.Note).HasMaxLength(1000);
            e.HasOne(d => d.Branch).WithMany().HasForeignKey(d => d.BranchId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(d => d.ClosedByUser).WithMany().HasForeignKey(d => d.ClosedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(d => new { d.BranchId, d.Date }).IsUnique();
            e.OwnsMany(d => d.Summary, b =>
            {
                b.ToJson();
                b.OwnsMany(i => i.Rows);
            });
            e.HasQueryFilter(d => d.TenantId == _tenantProvider.GetTenantId());
        });

        // ── Checklist (Kontrol Listesi ŞABLONU) ──
        // Şablon maddeleri şablonla yaşar/ölür → Cascade.
        modelBuilder.Entity<Checklist>()
            .HasMany(c => c.Items)
            .WithOne(i => i.Checklist)
            .HasForeignKey(i => i.ChecklistId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Checklist>().Property(c => c.Name).HasMaxLength(200);
        modelBuilder.Entity<ChecklistItem>().Property(i => i.Text).HasMaxLength(500);
        modelBuilder.Entity<ChecklistItem>().Property(i => i.Unit).HasMaxLength(10);
        // Şube/pozisyon silinirse liste sessizce "herkese" dönmesin → Restrict.
        modelBuilder.Entity<Checklist>().HasOne(c => c.Branch).WithMany()
            .HasForeignKey(c => c.BranchId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<Checklist>().HasOne(c => c.Position).WithMany()
            .HasForeignKey(c => c.PositionId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<Checklist>().Property(c => c.NotifyMissed).HasDefaultValue(true).HasSentinel(true);

        // Checklist + child ChecklistItem tenant filtresi. Child'a da matching filter:
        // EF "filtreli parent ile zorunlu ilişki" uyarısını engeller + izolasyon.
        modelBuilder.Entity<Checklist>().HasQueryFilter(
            c => c.TenantId == _tenantProvider.GetTenantId());
        modelBuilder.Entity<ChecklistItem>().HasQueryFilter(
            i => i.TenantId == _tenantProvider.GetTenantId());

        // ── ChecklistRun (doldurulmuş ÇALIŞTIRMA) ──
        // Şube: çalıştırma bir şubede olur. Şube silinse geçmiş çalıştırma korunur → Restrict.
        modelBuilder.Entity<ChecklistRun>()
            .HasOne(r => r.Branch)
            .WithMany()
            .HasForeignKey(r => r.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        // Şablon: çalıştırma hangi şablondan türedi. Şablon silinmesin → Restrict.
        modelBuilder.Entity<ChecklistRun>()
            .HasOne(r => r.Checklist)
            .WithMany()
            .HasForeignKey(r => r.ChecklistId)
            .OnDelete(DeleteBehavior.Restrict);

        // Başlatan/tamamlayan personel (audit). İki ayrı User FK'si — TimeOffRequest deseni.
        modelBuilder.Entity<ChecklistRun>()
            .HasOne(r => r.StartedByUser)
            .WithMany()
            .HasForeignKey(r => r.StartedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<ChecklistRun>()
            .HasOne(r => r.CompletedByUser)
            .WithMany()
            .HasForeignKey(r => r.CompletedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Çalıştırma maddeleri çalıştırmayla yaşar/ölür → Cascade.
        modelBuilder.Entity<ChecklistRun>()
            .HasMany(r => r.Items)
            .WithOne(i => i.ChecklistRun)
            .HasForeignKey(i => i.ChecklistRunId)
            .OnDelete(DeleteBehavior.Cascade);

        // İşaretleyen personel (audit). Silinse işaret durur → SetNull.
        modelBuilder.Entity<ChecklistRunItem>()
            .HasOne(i => i.CheckedByUser)
            .WithMany()
            .HasForeignKey(i => i.CheckedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<ChecklistRun>().Property(r => r.ChecklistName).HasMaxLength(200);
        modelBuilder.Entity<ChecklistRunItem>().ToTable("ChecklistRunItem");   // DbSet sonradan eklendi, tablo adı korunur
        modelBuilder.Entity<ChecklistRunItem>().Property(i => i.Text).HasMaxLength(500);
        modelBuilder.Entity<ChecklistRunItem>().Property(i => i.Note).HasMaxLength(500);
        modelBuilder.Entity<ChecklistRunItem>().Property(i => i.Comment).HasMaxLength(500);
        modelBuilder.Entity<ChecklistRunItem>().HasOne(i => i.CommentByUser).WithMany()
            .HasForeignKey(i => i.CommentByUserId).OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<ChecklistRunItem>().Property(i => i.Unit).HasMaxLength(10);
        foreach (var p in new[] { "Min", "Max", "Value" })
            modelBuilder.Entity<ChecklistRunItem>().Property<decimal?>(p).HasPrecision(10, 2);
        foreach (var p in new[] { "Min", "Max" })
            modelBuilder.Entity<ChecklistItem>().Property<decimal?>(p).HasPrecision(10, 2);

        // Ölçüm denetim kaydıdır: maddesiyle birlikte silinmez → Restrict.
        modelBuilder.Entity<ChecklistReading>().HasOne(r => r.ChecklistRunItem).WithMany()
            .HasForeignKey(r => r.ChecklistRunItemId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<ChecklistReading>().HasOne(r => r.User).WithMany()
            .HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<ChecklistReading>().Property(r => r.Value).HasPrecision(10, 2);
        modelBuilder.Entity<ChecklistReading>().Property(r => r.Correction).HasMaxLength(200);
        modelBuilder.Entity<ChecklistReading>().HasQueryFilter(r => r.TenantId == _tenantProvider.GetTenantId());

        // Aynı şube + şablon + gün için TEK çalıştırma (bir günde iki açılış olmaz) →
        // unique index. "Bugünün açılışını iki kez başlatma" hatasını DB'de engeller.
        modelBuilder.Entity<ChecklistRun>()
            .HasIndex(r => new { r.BranchId, r.ChecklistId, r.RunDate })
            .IsUnique();

        // ChecklistRun + child ChecklistRunItem tenant filtresi (matching, EF uyarısı için).
        modelBuilder.Entity<ChecklistRun>().HasQueryFilter(
            r => r.TenantId == _tenantProvider.GetTenantId());
        modelBuilder.Entity<ChecklistRunItem>().HasQueryFilter(
            i => i.TenantId == _tenantProvider.GetTenantId());

        // ── ShiftNote (Vardiya Notu / handoff akışı) ──
        // Şube: not bir şubeye ait. Şube silinse not geçmişi korunur → Restrict.
        modelBuilder.Entity<ShiftNote>()
            .HasOne(n => n.Branch)
            .WithMany()
            .HasForeignKey(n => n.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        // Notu bırakan personel (audit). Silinse not durur → SetNull.
        modelBuilder.Entity<ShiftNote>()
            .HasOne(n => n.CreatedByUser)
            .WithMany()
            .HasForeignKey(n => n.CreatedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<ShiftNote>().Property(n => n.Content).HasMaxLength(2000);
        modelBuilder.Entity<ShiftNote>().Property(n => n.Subject).HasMaxLength(80);
        modelBuilder.Entity<ShiftNote>().HasOne(n => n.ResolvedByUser).WithMany()
            .HasForeignKey(n => n.ResolvedByUserId).OnDelete(DeleteBehavior.SetNull);
        modelBuilder.Entity<ShiftNote>().HasOne(n => n.Task).WithMany()
            .HasForeignKey(n => n.TaskId).OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<ShiftNoteRead>().HasOne(r => r.ShiftNote).WithMany()
            .HasForeignKey(r => r.ShiftNoteId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<ShiftNoteRead>().HasOne(r => r.User).WithMany()
            .HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<ShiftNoteRead>().HasIndex(r => new { r.ShiftNoteId, r.UserId }).IsUnique();
        modelBuilder.Entity<ShiftNoteRead>().HasQueryFilter(r => r.TenantId == _tenantProvider.GetTenantId());

        // ── Vardiya nabzı ve takdir ──
        modelBuilder.Entity<ShiftPulse>(e =>
        {
            e.Property(p => p.Comment).HasMaxLength(500);
            e.HasOne(p => p.Branch).WithMany().HasForeignKey(p => p.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.TimeClock).WithMany().HasForeignKey(p => p.TimeClockId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(p => p.TimeClockId).IsUnique();
            e.HasIndex(p => new { p.BranchId, p.WorkDate });
            e.HasQueryFilter(p => p.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<ShiftThanks>(e =>
        {
            e.Property(t => t.Message).HasMaxLength(280);
            e.HasOne(t => t.Branch).WithMany().HasForeignKey(t => t.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(t => t.FromUser).WithMany().HasForeignKey(t => t.FromUserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(t => t.ToUser).WithMany().HasForeignKey(t => t.ToUserId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(t => new { t.ToUserId, t.CreatedAt });
            e.HasIndex(t => new { t.BranchId, t.CreatedAt });
            e.HasQueryFilter(t => t.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<TrainingCard>(e =>
        {
            e.Property(c => c.Title).HasMaxLength(80);
            e.Property(c => c.Steps).HasMaxLength(3000);
            e.Property(c => c.VideoUrl).HasMaxLength(500);
            e.HasOne(c => c.Branch).WithMany().HasForeignKey(c => c.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.Position).WithMany().HasForeignKey(c => c.PositionId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(c => c.TenantId);
            e.HasQueryFilter(c => c.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<TrainingProgress>(e =>
        {
            e.HasOne(p => p.Card).WithMany().HasForeignKey(p => p.CardId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.ApprovedByUser).WithMany().HasForeignKey(p => p.ApprovedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(p => new { p.CardId, p.UserId }).IsUnique();
            e.HasQueryFilter(p => p.TenantId == _tenantProvider.GetTenantId());
        });

        // ── Stok ve sipariş ──
        modelBuilder.Entity<Supplier>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(80);
            e.Property(s => s.Phone).HasMaxLength(25);
            e.Property(s => s.Email).HasMaxLength(200);
            e.Property(s => s.Note).HasMaxLength(300);
            e.HasOne(s => s.Branch).WithMany().HasForeignKey(s => s.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(s => new { s.TenantId, s.BranchId });
            e.HasQueryFilter(s => s.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StockItem>(e =>
        {
            e.Property(i => i.Name).HasMaxLength(80);
            e.Property(i => i.Group).HasMaxLength(40);
            e.Property(i => i.Unit).HasMaxLength(15);
            e.Property(i => i.PackName).HasMaxLength(15);
            foreach (var p in new[] { nameof(StockItem.PackSize), nameof(StockItem.OnHand) }) e.Property<decimal?>(p).HasPrecision(12, 2);
            foreach (var p in new[] { nameof(StockItem.MinLevel), nameof(StockItem.ParLevel) }) e.Property<decimal>(p).HasPrecision(12, 2);
            e.HasOne(i => i.Branch).WithMany().HasForeignKey(i => i.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(i => i.Supplier).WithMany().HasForeignKey(i => i.SupplierId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(i => i.CountedByUser).WithMany().HasForeignKey(i => i.CountedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(i => new { i.TenantId, i.BranchId });
            e.HasQueryFilter(i => i.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StockMovement>(e =>
        {
            e.Property(m => m.Delta).HasPrecision(12, 2);
            e.Property(m => m.After).HasPrecision(12, 2);
            e.Property(m => m.Note).HasMaxLength(200);
            e.HasOne(m => m.Item).WithMany().HasForeignKey(m => m.ItemId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.Order).WithMany().HasForeignKey(m => m.OrderId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(m => m.CreatedByUser).WithMany().HasForeignKey(m => m.CreatedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(m => new { m.ItemId, m.CreatedAt });
            e.HasQueryFilter(m => m.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StockOrder>(e =>
        {
            e.Property(o => o.Note).HasMaxLength(300);
            e.HasOne(o => o.Branch).WithMany().HasForeignKey(o => o.BranchId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(o => o.Supplier).WithMany().HasForeignKey(o => o.SupplierId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(o => o.CreatedByUser).WithMany().HasForeignKey(o => o.CreatedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(o => new { o.BranchId, o.Number }).IsUnique();
            e.HasQueryFilter(o => o.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StockOrderLine>(e =>
        {
            e.Property(l => l.Name).HasMaxLength(80);
            e.Property(l => l.Unit).HasMaxLength(15);
            e.Property(l => l.PackName).HasMaxLength(15);
            e.Property(l => l.PackSize).HasPrecision(12, 2);
            e.Property(l => l.Quantity).HasPrecision(12, 2);
            e.Property(l => l.Received).HasPrecision(12, 2);
            e.HasOne(l => l.Order).WithMany(o => o.Lines).HasForeignKey(l => l.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(l => l.Item).WithMany().HasForeignKey(l => l.ItemId).OnDelete(DeleteBehavior.Cascade);
            e.HasQueryFilter(l => l.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<DocumentType>(e =>
        {
            e.Property(d => d.Name).HasMaxLength(80);
            e.HasOne(d => d.Position).WithMany().HasForeignKey(d => d.PositionId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(d => d.TenantId);
            e.HasQueryFilter(d => d.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StaffDocument>(e =>
        {
            e.HasOne(d => d.Type).WithMany().HasForeignKey(d => d.TypeId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(d => d.User).WithMany().HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(d => d.ReceivedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.Property(d => d.Title).HasMaxLength(80);
            e.HasIndex(d => new { d.TypeId, d.UserId }).IsUnique();
            e.HasIndex(d => d.ExpiresOn);
            e.HasQueryFilter(d => d.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<DocumentFile>(e =>
        {
            e.HasOne(f => f.StaffDocument).WithMany(d => d.Files).HasForeignKey(f => f.StaffDocumentId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(f => f.User).WithMany().HasForeignKey(f => f.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(f => f.UploadedByUser).WithMany().HasForeignKey(f => f.UploadedByUserId).OnDelete(DeleteBehavior.SetNull);
            e.Property(f => f.StorageKey).HasMaxLength(100);
            e.Property(f => f.FileName).HasMaxLength(120);
            e.Property(f => f.ContentType).HasMaxLength(50);
            e.Property(f => f.ContentHash).HasMaxLength(64);
            e.Property(f => f.RejectNote).HasMaxLength(200);
            e.HasIndex(f => f.StorageKey).IsUnique();
            e.HasIndex(f => f.TenantId);
            e.HasQueryFilter(f => f.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StaffListTemplateItem>(e =>
        {
            e.Property(i => i.Title).HasMaxLength(100);
            e.Property(i => i.Note).HasMaxLength(200);
            e.HasIndex(i => new { i.TenantId, i.Kind });
            e.HasQueryFilter(i => i.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StaffList>(e =>
        {
            e.HasOne(l => l.User).WithMany().HasForeignKey(l => l.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(l => l.ClosedByUser).WithMany().HasForeignKey(l => l.ClosedByUserId).OnDelete(DeleteBehavior.SetNull);
            // Kişi başına her türden en çok bir açık liste.
            e.HasIndex(l => new { l.UserId, l.Kind }).IsUnique().HasFilter("\"ClosedAt\" IS NULL");
            e.HasIndex(l => l.TenantId);
            e.HasQueryFilter(l => l.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<StaffListStep>(e =>
        {
            e.HasOne(x => x.StaffList).WithMany(l => l.Steps).HasForeignKey(x => x.StaffListId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.DoneByUser).WithMany().HasForeignKey(x => x.DoneByUserId).OnDelete(DeleteBehavior.SetNull);
            e.Property(x => x.Title).HasMaxLength(100);
            e.Property(x => x.Note).HasMaxLength(200);
            e.HasQueryFilter(x => x.TenantId == _tenantProvider.GetTenantId());
        });

        modelBuilder.Entity<Position>().Property(p => p.TipPoints).HasPrecision(4, 2);
        modelBuilder.Entity<TipPool>(e =>
        {
            e.Property(p => p.Amount).HasPrecision(12, 2);
            e.HasOne(p => p.Branch).WithMany().HasForeignKey(p => p.BranchId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(p => p.Shares).WithOne(s => s.Pool).HasForeignKey(s => s.PoolId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(p => new { p.BranchId, p.To });
            e.HasQueryFilter(p => p.TenantId == _tenantProvider.GetTenantId());
        });
        modelBuilder.Entity<TipShare>(e =>
        {
            e.Property(s => s.Hours).HasPrecision(7, 2);
            e.Property(s => s.Points).HasPrecision(4, 2);
            e.Property(s => s.Amount).HasPrecision(12, 2);
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(s => new { s.PoolId, s.UserId }).IsUnique();
            e.HasQueryFilter(s => s.TenantId == _tenantProvider.GetTenantId());
        });

        // Feed sorgusu: "bu şubenin bu gün(ler)deki notları" — şube + tarih sık sorgulanır.
        modelBuilder.Entity<ShiftNote>()
            .HasIndex(n => new { n.BranchId, n.NoteDate });

        // ShiftNote tenant'a ait -> global filtre (tenant izolasyonu).
        modelBuilder.Entity<ShiftNote>().HasQueryFilter(
            n => n.TenantId == _tenantProvider.GetTenantId());

        // ── Announcement (Duyuru) ──
        // Hedef şube (nullable). Şube silinse duyuru kalsın → SetNull.
        modelBuilder.Entity<Announcement>()
            .HasOne(a => a.Branch)
            .WithMany()
            .HasForeignKey(a => a.BranchId)
            .OnDelete(DeleteBehavior.SetNull);

        // Duyuruyu yapan yönetici (audit). Silinse duyuru durur → SetNull.
        modelBuilder.Entity<Announcement>()
            .HasOne(a => a.CreatedByUser)
            .WithMany()
            .HasForeignKey(a => a.CreatedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<Announcement>().Property(a => a.Title).HasMaxLength(200);
        modelBuilder.Entity<Announcement>().Property(a => a.Body).HasMaxLength(4000);

        // Announcement tenant'a ait -> global filtre (tenant izolasyonu).
        modelBuilder.Entity<Announcement>().HasQueryFilter(
            a => a.TenantId == _tenantProvider.GetTenantId());

        modelBuilder.Entity<AnnouncementRecipient>().HasOne(r => r.Announcement).WithMany(a => a.Recipients)
            .HasForeignKey(r => r.AnnouncementId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<AnnouncementRecipient>().HasOne(r => r.User).WithMany()
            .HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<AnnouncementRecipient>().HasIndex(r => new { r.AnnouncementId, r.UserId }).IsUnique();
        modelBuilder.Entity<AnnouncementRecipient>().HasQueryFilter(r => r.TenantId == _tenantProvider.GetTenantId());

        // ── Attachment (Dosya/Fotoğraf iliştirme) ──
        // Yükleyen personel (audit). Silinse kayıt durur → SetNull.
        modelBuilder.Entity<Attachment>()
            .HasOne(a => a.UploadedByUser)
            .WithMany()
            .HasForeignKey(a => a.UploadedByUserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<Attachment>().Property(a => a.StorageKey).HasMaxLength(500);
        modelBuilder.Entity<Attachment>().Property(a => a.ContentType).HasMaxLength(100);
        modelBuilder.Entity<Attachment>().Property(a => a.FileName).HasMaxLength(255);

        // Sorgu: "şu varlığın iliştirmeleri" (OwnerType + OwnerId) sık sorgulanır.
        modelBuilder.Entity<Attachment>()
            .HasIndex(a => new { a.OwnerType, a.OwnerId });

        // Attachment tenant'a ait -> global filtre (tenant izolasyonu).
        modelBuilder.Entity<Attachment>().HasQueryFilter(
            a => a.TenantId == _tenantProvider.GetTenantId());

        // User: TenantId üzerinden global filtre.
        // Her User sorgusuna otomatik "WHERE TenantId = currentTenant" eklenir.
        modelBuilder.Entity<User>().HasQueryFilter(
            u => u.TenantId == _tenantProvider.GetTenantId());

        // User.Email her tenant içinde benzersiz olsun
        modelBuilder.Entity<User>()
            .HasIndex(u => new { u.TenantId, u.Email })
            .IsUnique();
        // Giriş yalnız e-postayla yapılır: aynı adres iki işletmede olursa kişi hangisine gireceğini
        // seçemez. Handler'lar bakıyor; aynı anda gelen iki kaydı yalnız bu engeller.
        modelBuilder.Entity<User>().HasIndex(u => u.Email).IsUnique();

        // Tenant -> Users ilişkisi
        modelBuilder.Entity<User>()
            .HasOne(u => u.Tenant)
            .WithMany(t => t.Users)
            .HasForeignKey(u => u.TenantId)
            .OnDelete(DeleteBehavior.Cascade);
        // UserRole: çoğa-çok köprüsü
        modelBuilder.Entity<UserRole>()
            .HasOne(ur => ur.User)
            .WithMany(u => u.UserRoles)
            .HasForeignKey(ur => ur.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<UserRole>()
            .HasOne(ur => ur.Role)
            .WithMany(r => r.UserRoles)
            .HasForeignKey(ur => ur.RoleId)
            .OnDelete(DeleteBehavior.Cascade);

        // Aynı kullanıcıya aynı rol iki kez atanmasın
        modelBuilder.Entity<UserRole>()
            .HasIndex(ur => new { ur.UserId, ur.RoleId })
            .IsUnique();

        // UserRole tenant'a ait -> global filtre
        modelBuilder.Entity<UserRole>().HasQueryFilter(
            ur => ur.TenantId == _tenantProvider.GetTenantId());
        // ── UserBranch (Kullanıcı-Şube köprüsü) ──
        modelBuilder.Entity<UserBranch>()
            .HasOne(ub => ub.User)
            .WithMany(u => u.UserBranches)
            .HasForeignKey(ub => ub.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<UserBranch>()
            .HasOne(ub => ub.Branch)
            .WithMany(b => b.UserBranches)
            .HasForeignKey(ub => ub.BranchId)
            .OnDelete(DeleteBehavior.Cascade);

        // Aynı kullanıcı aynı şubeye iki kez atanmasın
        modelBuilder.Entity<UserBranch>()
            .HasIndex(ub => new { ub.UserId, ub.BranchId })
            .IsUnique();

        // UserBranch tenant'a ait -> global filtre
        modelBuilder.Entity<UserBranch>().HasQueryFilter(
            ub => ub.TenantId == _tenantProvider.GetTenantId());

        // Roller her tenant için ortak referans verisi (seed)
        var seedDate = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        modelBuilder.Entity<Role>().HasData(
            new Role { Id = Guid.Parse("11111111-1111-1111-1111-111111111111"), Type = RoleType.Owner, Name = "Sahip", CreatedAt = seedDate },
            new Role { Id = Guid.Parse("22222222-2222-2222-2222-222222222222"), Type = RoleType.Manager, Name = "Yönetici", CreatedAt = seedDate },
            new Role { Id = Guid.Parse("33333333-3333-3333-3333-333333333333"), Type = RoleType.AssistantManager, Name = "Asistan Yönetici", CreatedAt = seedDate },
            new Role { Id = Guid.Parse("44444444-4444-4444-4444-444444444444"), Type = RoleType.Staff, Name = "Personel", CreatedAt = seedDate },
            new Role { Id = Guid.Parse("55555555-5555-5555-5555-555555555555"), Type = RoleType.Supplier, Name = "Tedarikçi", CreatedAt = seedDate },
            new Role { Id = Guid.Parse("66666666-6666-6666-6666-666666666666"), Type = RoleType.Trainer, Name = "Eğitmen", CreatedAt = seedDate },
            new Role { Id = Guid.Parse("77777777-7777-7777-7777-777777777777"), Type = RoleType.Custom, Name = "Özel rol", CreatedAt = seedDate }
        );

        // ── CustomRole (işletmenin kendi rolü) ──
        modelBuilder.Entity<CustomRole>().Property(r => r.Name).HasMaxLength(40);
        modelBuilder.Entity<CustomRole>().HasIndex(r => new { r.TenantId, r.Name }).IsUnique();
        modelBuilder.Entity<CustomRole>().HasQueryFilter(r => r.TenantId == _tenantProvider.GetTenantId());
        // Rol kullanılırken silinemez: kişi izinsiz kalmasın.
        modelBuilder.Entity<User>()
            .HasOne(u => u.CustomRole).WithMany().HasForeignKey(u => u.CustomRoleId).OnDelete(DeleteBehavior.Restrict);

        // ── ShiftSwap (Vardiya Havuzu talebi) ──
        // Shift silinirse ilişkili havuz talepleri de anlamsız kalır → Cascade
        // (ChecklistRunItem/ChecklistRun deseninin aynısı: intrinsik çocuk kayıt).
        modelBuilder.Entity<ShiftSwap>()
            .HasOne(s => s.Shift)
            .WithMany()
            .HasForeignKey(s => s.ShiftId)
            .OnDelete(DeleteBehavior.Cascade);

        // Talep eden (audit — TimeOffRequest.User deseni). Kullanıcı silinse
        // geçmiş talep durur → Restrict.
        modelBuilder.Entity<ShiftSwap>()
            .HasOne(s => s.RequestedByUser)
            .WithMany()
            .HasForeignKey(s => s.RequestedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Hedef (nullable, bu turda hep null — Takas için ayrılmış). Kullanıcı
        // silinse hedef boşa düşer → SetNull (Shift.UserId ile aynı desen).
        modelBuilder.Entity<ShiftSwap>()
            .HasOne(s => s.TargetUser)
            .WithMany()
            .HasForeignKey(s => s.TargetUserId)
            .OnDelete(DeleteBehavior.SetNull);

        // Onay kuyruğu sorgusu: "bu tenant'ta Pending olan talepler" sık sorgulanır.
        modelBuilder.Entity<ShiftSwap>()
            .HasIndex(s => s.Status);

        // Bir vardiyanın havuz geçmişini okumak (audit) için.
        modelBuilder.Entity<ShiftSwap>()
            .HasIndex(s => s.ShiftId);

        modelBuilder.Entity<ShiftSwap>()
            .Property(s => s.Note).HasMaxLength(300);

        // ShiftSwap tenant'a ait -> global filtre (tenant izolasyonu).
        modelBuilder.Entity<ShiftSwap>().HasQueryFilter(
            s => s.TenantId == _tenantProvider.GetTenantId());

        // ── ShiftPoolSettings (Havuz onay modu) ──
        // Tenant başına TEK kayıt → OvertimeSettings ile aynı desen.
        modelBuilder.Entity<ShiftPoolSettings>()
            .HasIndex(s => s.TenantId)
            .IsUnique();

        modelBuilder.Entity<ShiftPoolSettings>().HasQueryFilter(
            s => s.TenantId == _tenantProvider.GetTenantId());

        // RefreshToken ilişkisi + tenant filtresi
        modelBuilder.Entity<RefreshToken>()
            .HasOne(rt => rt.User)
            .WithMany(u => u.RefreshTokens)
            .HasForeignKey(rt => rt.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<RefreshToken>().HasQueryFilter(
            rt => rt.TenantId == _tenantProvider.GetTenantId());

        // OneTimeToken (davet + şifre sıfırlama) — RefreshToken'la aynı desen.
        // User'a nav koleksiyonu açmıyoruz (token'a hep hash üzerinden gidilir).
        modelBuilder.Entity<OneTimeToken>()
            .HasOne(t => t.User)
            .WithMany()
            .HasForeignKey(t => t.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Aramalar hep hash'le (accept-invite / reset-password) → index.
        modelBuilder.Entity<OneTimeToken>()
            .HasIndex(t => t.TokenHash);

        modelBuilder.Entity<OneTimeToken>().HasQueryFilter(
            t => t.TenantId == _tenantProvider.GetTenantId());

        // ConsentRecord: KVKK onayının kanıtı. Kanıt kişiyle birlikte sessizce silinmesin → Restrict.
        modelBuilder.Entity<ConsentRecord>(e =>
        {
            e.HasOne(c => c.User).WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Restrict);
            e.Property(c => c.TextVersion).HasMaxLength(40);
            e.Property(c => c.IpAddress).HasMaxLength(64);
            e.HasIndex(c => new { c.TenantId, c.UserId });
            e.HasQueryFilter(c => c.TenantId == _tenantProvider.GetTenantId());
        });

        // SubscriptionEvent: yönetim ekranının işlem geçmişi (süre, ödeme, askı).
        modelBuilder.Entity<SubscriptionEvent>()
            .HasOne(e => e.Tenant)
            .WithMany()
            .HasForeignKey(e => e.TenantId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<SubscriptionEvent>().Property(e => e.Amount).HasPrecision(10, 2);
        modelBuilder.Entity<SubscriptionEvent>().Property(e => e.Note).HasMaxLength(500);
        modelBuilder.Entity<SubscriptionEvent>().Property(e => e.By).HasMaxLength(200);
        modelBuilder.Entity<SubscriptionEvent>().HasIndex(e => new { e.TenantId, e.CreatedAt });
        modelBuilder.Entity<SubscriptionEvent>().HasQueryFilter(
            e => e.TenantId == _tenantProvider.GetTenantId());

        // CardCode: işletmeye ait değil, filtre yok. Varsayılanlar düz SQL ile kod eklenebilsin diye.
        modelBuilder.Entity<CardCode>(e =>
        {
            e.Property(c => c.Id).HasDefaultValueSql("gen_random_uuid()");
            e.Property(c => c.CreatedAt).HasDefaultValueSql("now()");
            e.Property(c => c.Days).HasDefaultValue(30);
            e.Property(c => c.Code).HasMaxLength(16);
            e.Property(c => c.Note).HasMaxLength(200);
            e.HasIndex(c => c.Code).IsUnique();
            e.Property(c => c.UsedAt).IsConcurrencyToken();
        });

        // PriceRequest: siteden gelir, işletmeye ait değil, filtre yok.
        modelBuilder.Entity<PriceRequest>(e =>
        {
            e.Property(r => r.Name).HasMaxLength(150);
            e.Property(r => r.Business).HasMaxLength(150);
            e.Property(r => r.Email).HasMaxLength(200);
            e.Property(r => r.Phone).HasMaxLength(25);
            e.Property(r => r.Message).HasMaxLength(1000);
            e.HasIndex(r => r.CreatedAt);
        });

        // TenantNote: kurucunun görüşme notu. Feedback: sahibin kurucuya mesajı.
        modelBuilder.Entity<TenantNote>()
            .HasOne(n => n.Tenant).WithMany().HasForeignKey(n => n.TenantId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<TenantNote>().Property(n => n.Text).HasMaxLength(2000);
        modelBuilder.Entity<TenantNote>().Property(n => n.By).HasMaxLength(200);
        modelBuilder.Entity<TenantNote>().HasIndex(n => new { n.TenantId, n.CreatedAt });
        modelBuilder.Entity<TenantNote>().HasQueryFilter(
            n => n.TenantId == _tenantProvider.GetTenantId());

        modelBuilder.Entity<Feedback>()
            .HasOne(f => f.Tenant).WithMany().HasForeignKey(f => f.TenantId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<Feedback>()
            .HasOne(f => f.User).WithMany().HasForeignKey(f => f.UserId).OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<Feedback>().Property(f => f.Text).HasMaxLength(2000);
        modelBuilder.Entity<Feedback>().HasIndex(f => new { f.TenantId, f.CreatedAt });
        modelBuilder.Entity<Feedback>().HasQueryFilter(
            f => f.TenantId == _tenantProvider.GetTenantId());
    }

    // SaveChanges damgalama: yeni eklenen ITenantEntity kayıtlarına
    // otomatik TenantId yaz. Geliştirici elle set etmeyi unutsa bile doğru tenant'a gider.
    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetTenantId();

        foreach (var entry in ChangeTracker.Entries<ITenantEntity>())
        {
            if (entry.State == EntityState.Added && tenantId.HasValue)
            {
                entry.Entity.TenantId = tenantId.Value;
            }
        }

        return await base.SaveChangesAsync(cancellationToken);
    }
}