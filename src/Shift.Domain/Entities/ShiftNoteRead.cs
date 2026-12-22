using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// "Okudum": defterdeki notu kimin gördüğü. Not başına kişi başına bir satır.
public class ShiftNoteRead : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    public Guid ShiftNoteId { get; set; }
    public ShiftNote ShiftNote { get; set; } = null!;

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
}
