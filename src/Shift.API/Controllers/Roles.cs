namespace Shift.API.Controllers;

// Uçların kaba rol kapıları. Şube, kişi ve özel rolün (Custom) izinleri: Application/Common/Authorization/AccessPolicy.
internal static class Roles
{
    public const string Owner = "Owner";
    public const string Managers = "Owner,Manager,Custom";
    public const string Leads = "Owner,Manager,AssistantManager,Custom"; // + kıdemli (vardiya sorumlusu)
    public const string Panel = "Owner,Manager,AssistantManager,Trainer,Custom"; // + eğitmen: şube ekranlarını açar
    public const string Teachers = "Owner,Manager,Trainer,Custom";
    public const string Team = "Owner,Manager,AssistantManager,Trainer,Custom,Staff";
}
