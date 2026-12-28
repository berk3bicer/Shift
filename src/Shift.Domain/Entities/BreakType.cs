using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Molanın ücretten ne kadarı düşülür. Over: yalnız türün süresini aşan kısım.
public enum BreakDeduction { None = 0, All = 1, Over = 2 }

// İşletmenin mola türleri. Silinen tür pasif olur; geçmiş molalar kendi kopyalarını taşır.
public class BreakType : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int Minutes { get; set; }
    public BreakDeduction Deduction { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    // Her işletme bu ikisiyle başlar. Var olan işletmelere aynısını ClockBreaks migration'ı yazar.
    public static BreakType[] Defaults(Guid tenantId) =>
    [
        new() { TenantId = tenantId, Name = "Yemek molası", Minutes = 60, Deduction = BreakDeduction.All, SortOrder = 0 },
        new() { TenantId = tenantId, Name = "Kısa mola", Minutes = 15, Deduction = BreakDeduction.None, SortOrder = 1 }
    ];
}
