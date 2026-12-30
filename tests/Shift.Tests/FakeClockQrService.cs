using Shift.Application.Common.Interfaces;

namespace Shift.Tests;

// Testlerde QR imzası yerine basit kural: "ok" şube ekranının, "ok:{kişi}" o kişinin açtığı kod.
public class FakeClockQrService : IClockQrService
{
    public ClockQrToken Issue(Guid branchId, Guid? openedBy) => new(openedBy is { } id ? $"ok:{id}" : "ok", 10, 10);

    public ClockQrSource? Read(Guid branchId, string? token)
        => token == "ok" ? new(null) : token?.StartsWith("ok:") == true ? new(Guid.Parse(token[3..])) : null;

    // "ok@{UTC an}" o an ekranda olan kod.
    public ClockQrPast? ReadPast(Guid branchId, string? token)
        => token?.StartsWith("ok@") == true
            ? new(DateTime.Parse(token[3..], null, System.Globalization.DateTimeStyles.RoundtripKind), new(null)) : null;

    public string IssueTicket(Guid userId, Guid branchId, Guid recordId, long state, Guid? openedBy)
        => $"{userId}|{branchId}|{recordId}|{state}|{openedBy}";

    public ClockQrPass? ReadTicket(Guid userId, Guid branchId, string? ticket)
        => ticket?.Split('|') is [var u, var b, var r, var s, var o] && u == userId.ToString() && b == branchId.ToString()
            ? new(Guid.Parse(r), long.Parse(s), o.Length == 0 ? null : Guid.Parse(o)) : null;
}
