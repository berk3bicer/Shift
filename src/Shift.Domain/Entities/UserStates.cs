using System.Linq.Expressions;

namespace Shift.Domain.Entities;

// Hesabı açılmamış: pasif, şifresiz, silinmemiş ve pasifleştirilmemiş. Ayrılmış: diğer bütün pasifler.
// Sorguda ifadeler, bellekteki kayıtta yöntemler kullanılır.
public static class UserStates
{
    public static readonly Expression<Func<User, bool>> Pending =
        u => !u.IsActive && u.PasswordHash == "" && u.ErasedAt == null && u.DeactivatedAt == null;

    public static readonly Expression<Func<User, bool>> ActiveOrPending =
        u => u.IsActive || (u.PasswordHash == "" && u.ErasedAt == null && u.DeactivatedAt == null);

    public static bool IsPending(this User u)
        => !u.IsActive && u.PasswordHash == "" && u.ErasedAt == null && u.DeactivatedAt == null;

    public static bool HasLeft(this User u) => !u.IsActive && !u.IsPending();
}
