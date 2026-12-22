namespace Shift.API.Controllers;

// Uçların kaba rol kapıları. Şube ve kişi kuralları: Application/Common/Authorization/AccessPolicy.
internal static class Roles
{
    public const string Owner = "Owner";
    public const string Managers = "Owner,Manager";
    public const string Leads = "Owner,Manager,AssistantManager"; // + kıdemli (vardiya sorumlusu)
    public const string Team = "Owner,Manager,AssistantManager,Staff";
}
