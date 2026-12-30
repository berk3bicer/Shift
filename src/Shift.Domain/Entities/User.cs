using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public class User : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;

    public string FullName { get; set; } = string.Empty;
    public string? Email { get; set; } = string.Empty; // null: e-postasız eklendi. Aktif kişinin hep vardır.
    public string PasswordHash { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public bool IsActive { get; set; } = true;

    // E-postanın sahibi olduğunu kanıtladığı an (doğrulama, davet ya da şifre bağlantısı). null = doğrulanmadı.
    public DateTime? EmailVerifiedAt { get; set; }

    // Ayrılan kişinin bilgileri silindi (EraseStaffCommand): adı ve iletişimi yok, yalnız saat ve bordro satırları durur.
    public DateTime? ErasedAt { get; set; }

    // ── Yıllık izin (LeaveRules). Doğum tarihi tutulmaz: yalnız "en az 20 gün" işareti. ──
    public DateOnly? EmploymentStartDate { get; set; }
    public bool LeaveMinimumTwenty { get; set; }          // 18 ve altı ya da 50 ve üstü
    public DayOfWeek? WeeklyRestDay { get; set; } = DayOfWeek.Sunday;   // null = değişken

    // ── Bordro dosyası ──
    public string? PayrollCode { get; set; }        // müşavirin programındaki numara (TC kimlik değil); işletmede tekil
    public PayrollBasis PayrollBasis { get; set; }  // kaydı olmayan günün anlamı
    public DateOnly? EmploymentEndDate { get; set; }     // ayrıldığı gün; tahmin edilmez, sorulur
    public DateTime? DeactivatedAt { get; set; }         // hesabın pasifleştirildiği an (UTC)

    // Birincil pozisyon — bordro/mesai ücreti bu pozisyonun HourlyRate'inden gelir.
    // Nullable: bir personel (henüz) pozisyonsuz olabilir (davet edilmiş ama atanmamış).
    // Çok-pozisyonlu ücret ileride gerekirse vardiya-bazlı türetmeye geçilir (şimdilik YAGNI).
    public Guid? PositionId { get; set; }
    public Position? Position { get; set; }

    // Kişiye özel saat ücreti. Doluysa pozisyonun ücretinin YERİNE geçer (kıdem, pazarlık).
    // null = pozisyon ücreti geçerli.
    public decimal? HourlyRateOverride { get; set; }

    // Bütün şubelere bakar (bölge müdürü, gezici eğitmen): sonradan açılan şube de kendiliğinden eklenir.
    // Şubeleri yine UserBranches'ta satır satır durur.
    public bool AllBranches { get; set; }

    // Yöneticiye ücret, maliyet ve bordro kapalı (sahip açar kapatır). Yalnız Yönetici rolünde anlamlı.
    public bool PayHidden { get; set; }

    // Yalnız sahipte anlamlı: "Günlük işleri ben de yürütüyorum". Kapalıyken onay ve uyarı bildirimleri
    // yetki verdiği müdürlere gider; kimse yoksa yine sahibe (Notifier).
    public bool RunsDailyWork { get; set; }

    // İşletmenin kendi rolü. Yalnız rolü RoleType.Custom olan kişide doludur.
    public Guid? CustomRoleId { get; set; }
    public CustomRole? CustomRole { get; set; }

    public ICollection<UserRole> UserRoles { get; set; } = new List<UserRole>();

    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();

    public ICollection<UserBranch> UserBranches { get; set; } = new List<UserBranch>();
}