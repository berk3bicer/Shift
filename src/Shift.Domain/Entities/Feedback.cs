using Shift.Domain.Common;

namespace Shift.Domain.Entities;

public enum FeedbackKind
{
    Problem = 0,
    Idea = 1,
    Question = 2
}

// İşletme sahibinin panelden kurucuya yazdığı mesaj ("Bize yaz").
public class Feedback : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public FeedbackKind Kind { get; set; }
    public string Text { get; set; } = string.Empty;
    public DateTime? HandledAt { get; set; } // kurucu ilgilendi
}
