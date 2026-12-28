using System.Security.Cryptography;
using System.Text;
using Shift.Application.Common.Services.Overtime;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Timesheets;

public enum TimesheetState
{
    NotSent = 0,
    Waiting = 1,
    Approved = 2,
    Disputed = 3,
    Outdated = 4   // gönderildikten sonra saatler değişti
}

public record TimesheetApprovalDto(Guid? Id, TimesheetState State, DateTime? SentAt, DateTime? RespondedAt, string? Note, DateOnly? DisputedDay);

// Onayın neye verildiği ve hâlâ geçerli olup olmadığı. Cetvel, Saatlerim ve ay sonu hazırlığı ortak kullanır.
public static class TimesheetApprovals
{
    // Gece vardiyasındaki kişi gece yarısından sonra hâlâ içeridedir; 16 saati geçen kayıt unutulmuştur.
    public static bool OutMissing(DateTime checkIn, DateTime now) => checkIn.AddHours(16) < now;

    public static string Fingerprint(IEnumerable<WorkedDay> days)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
            string.Join(";", days.Select(d => $"{d.Day:yyyy-MM-dd}:{d.PaidMinutes}")))));

    // Geçerli olan en yeni satırdır.
    public static TimesheetApprovalDto State(TimesheetApproval? latest, IEnumerable<WorkedDay> days)
    {
        if (latest is null) return new(null, TimesheetState.NotSent, null, null, null, null);
        var state = latest.Fingerprint != Fingerprint(days) ? TimesheetState.Outdated
            : latest.Status switch
            {
                TimesheetStatus.Approved => TimesheetState.Approved,
                TimesheetStatus.Disputed => TimesheetState.Disputed,
                _ => TimesheetState.Waiting
            };
        return new(latest.Id, state, latest.SentAt, latest.RespondedAt, latest.Note, latest.DisputedDay);
    }
}
