namespace Shift.Application.Common.Exceptions;

// İşletme salt okunur: kayıtlar görülür, değişiklik yapılamaz (HTTP 402).
public class SubscriptionInactiveException()
    : Exception("İşletmenin aboneliği aktif değil. Kayıtları görebilirsin, değişiklik için aboneliğin yenilenmesi gerekiyor.");
