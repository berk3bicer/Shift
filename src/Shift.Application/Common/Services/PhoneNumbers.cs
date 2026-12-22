namespace Shift.Application.Common.Services;

// Telefon: yazıldığı gibi saklanır, yalnız aranabilir olduğu denetlenir.
public static class PhoneNumbers
{
    public const string Error = "Telefon numarası geçersiz. Örnek: 0532 123 45 67";

    public static bool IsValid(string? phone)
        => string.IsNullOrWhiteSpace(phone)
           || (phone.Length <= 25 && phone.All(c => char.IsAsciiDigit(c) || " +-()".Contains(c))
               && phone.Count(char.IsAsciiDigit) is >= 10 and <= 15);

    public static string? Clean(string? phone) => string.IsNullOrWhiteSpace(phone) ? null : phone.Trim();
}
