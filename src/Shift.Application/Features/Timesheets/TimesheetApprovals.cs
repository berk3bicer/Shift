using System.Globalization;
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

    // Kaydın "kişi işteydi" diye sayıldığı son an. Çıkışı unutulan kayıt sonsuza dek sürmez: kendi vardiyasının
    // bitişinde (vardiyasızsa 16 saatte) biter; yoksa sonraki günlerin devamsızlığını örter.
    public static DateTime CoversUntil(DateTime checkIn, DateTime? checkOut, DateTime? shiftEnd, DateTime now)
        => checkOut ?? (OutMissing(checkIn, now) ? shiftEnd ?? checkIn.AddHours(16) : now);

    // Onay yalnız toplama değil, saatlerin kendisine verilir: giriş, çıkış, şube, mola ya da sayılan süre
    // değişirse onay eskir. Yönetici dakika yazdığı için saniye farkı değişiklik sayılmaz.
    private const string Current = "v2:";

    public static string Fingerprint(StaffOvertimeSummary summary)
        => Current + Convert.ToBase64String(Hash(summary.Entries
            .OrderBy(e => e.In).ThenBy(e => e.Out).ThenBy(e => e.BranchId)
            .Select(e => string.Create(CultureInfo.InvariantCulture,
                $"{e.BranchId:N}|{e.In:yyyy-MM-ddTHH:mm}|{e.Out:yyyy-MM-ddTHH:mm}|{Math.Round(e.Minutes, MidpointRounding.AwayFromZero)}|{e.BreakMinutes}"))));

    // Eski onaylar yalnız günlerin süresini tutuyordu; verildikleri kuralla okunur ki yayınla birlikte hepsi eskimesin.
    public static bool Matches(string stored, StaffOvertimeSummary summary)
        => stored == (stored.StartsWith(Current, StringComparison.Ordinal) ? Fingerprint(summary)
            : Convert.ToHexString(Hash(summary.Days.Select(d => string.Create(CultureInfo.InvariantCulture, $"{d.Day:yyyy-MM-dd}:{d.PaidMinutes}")))));

    private static byte[] Hash(IEnumerable<string> lines) => SHA256.HashData(Encoding.UTF8.GetBytes(string.Join(";", lines)));

    // Geçerli olan en yeni satırdır.
    public static TimesheetApprovalDto State(TimesheetApproval? latest, StaffOvertimeSummary summary)
    {
        if (latest is null) return new(null, TimesheetState.NotSent, null, null, null, null);
        var state = !Matches(latest.Fingerprint, summary) ? TimesheetState.Outdated
            : latest.Status switch
            {
                TimesheetStatus.Approved => TimesheetState.Approved,
                TimesheetStatus.Disputed => TimesheetState.Disputed,
                _ => TimesheetState.Waiting
            };
        return new(latest.Id, state, latest.SentAt, latest.RespondedAt, latest.Note, latest.DisputedDay);
    }
}
