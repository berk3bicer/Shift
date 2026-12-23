using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public class Role : BaseEntity
{
    public RoleType Type { get; set; }
    public string Name { get; set; } = string.Empty;

    public ICollection<UserRole> UserRoles { get; set; } = new List<UserRole>();
}

public enum RoleType
{
    Owner = 0,            // İşletme sahibi
    Manager = 1,          // Yönetici / Müdür
    AssistantManager = 2, // Asistan yönetici
    Staff = 3,            // Personel (barista, kasiyer...)
    Supplier = 4,         // Tedarikçi
    Trainer = 5,          // Eğitmen: şube şube gezip eğitir ve kontrol eder; çizelge, izin ve ücrete karışmaz
    Custom = 6            // İşletmenin kendi rolü: neleri yapabileceği CustomRole.Permissions'ta
}

public static class RoleRank
{
    // Yetki sırası (küçük = üstte). Sonradan eklenen eğitmen ve özel rolün yeri kıdemli ile personel arasıdır.
    public static int Rank(this RoleType role) => role switch
    {
        RoleType.Trainer => 25,
        RoleType.Custom => 26,
        _ => (int)role * 10
    };
}