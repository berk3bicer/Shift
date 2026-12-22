namespace Shift.Application.Common.Services;

// E-posta büyük/küçük harfe bakılmadan aynıdır: "Ayse@Gmail.com" ile davet edilen kişi
// "ayse@gmail.com" yazarak girebilmeli. Yazarken bu biçimde saklanır; ararken eski kayıtlar
// için veritabanındaki değer de küçültülür.
public static class EmailText
{
    public static string Clean(string email) => email.Trim().ToLowerInvariant();
}
