using Shift.Application.Common.Services;

namespace Shift.Application.Features.Admin;

// Sıra = öncelik: önce söz verilen arama ve gelen mesaj, sonra süre, en son kullanım.
public enum AttentionReason
{
    CallBack = 0,   // "tekrar ara" günü geldi
    Message = 1,    // cevaplanmamış mesaj
    Overdue = 2,    // ödemesi gecikti
    Ended = 3,      // süresi yeni bitti
    Ending = 4,     // süresi bitmek üzere
    SetupStuck = 5, // kurulumu yarım
    Idle = 6        // bir haftadır girilmiyor
}

public record AttentionInput(
    DateTime CreatedAt, SubscriptionStatus Status, bool SetupDone, DateTime? LastSeenAt,
    DateTime? LastNoteAt, DateOnly? CallBackOn, int OpenMessages);

// "Bugün kimi aramalıyım" kararının TEK yeri. Görüşme notu yazılan işletme listeden iner:
// süre uyarıları o bitiş için, kurulum ve kullanım uyarıları bir haftalığına.
public static class AttentionRules
{
    public const int SetupDays = 2, WarnDays = 7, EndedDays = 14;

    public static List<AttentionReason> Of(AttentionInput t, DateTime utcNow)
    {
        var reasons = new List<AttentionReason>();
        var today = DateOnly.FromDateTime(BusinessTime.FromUtc(utcNow));
        if (t.CallBackOn <= today) reasons.Add(AttentionReason.CallBack);
        if (t.OpenMessages > 0) reasons.Add(AttentionReason.Message);

        var end = t.Status.EndsAt;
        bool TalkedSince(DateTime when) => t.LastNoteAt >= when;
        switch (t.Status.State)
        {
            case SubscriptionState.Grace when !TalkedSince(end.AddDays(-SubscriptionRules.GraceDays)):
                reasons.Add(AttentionReason.Overdue);
                break;
            case SubscriptionState.ReadOnly when end > utcNow.AddDays(-EndedDays) && !TalkedSince(end):
                reasons.Add(AttentionReason.Ended);
                break;
            case SubscriptionState.Trial or SubscriptionState.Active
                when end <= utcNow.AddDays(WarnDays) && !TalkedSince(end.AddDays(-WarnDays)):
                reasons.Add(AttentionReason.Ending);
                break;
        }

        if (!t.Status.CanWrite || t.CallBackOn > today || TalkedSince(utcNow.AddDays(-WarnDays))) return reasons;
        if (!t.SetupDone && t.CreatedAt <= utcNow.AddDays(-SetupDays)) reasons.Add(AttentionReason.SetupStuck);
        if ((t.LastSeenAt ?? t.CreatedAt) <= utcNow.AddDays(-WarnDays)) reasons.Add(AttentionReason.Idle);
        return reasons;
    }
}
