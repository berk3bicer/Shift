using Shift.Application.Common.Interfaces;

namespace Shift.Tests;

// Testlerde QR imzası yerine basit kural: "ok" şube ekranının, "ok:{kişi}" o kişinin açtığı kod.
public class FakeClockQrService : IClockQrService
{
    public ClockQrToken Issue(Guid branchId, Guid? openedBy) => new(openedBy is { } id ? $"ok:{id}" : "ok", 20, 20);

    public ClockQrSource? Read(Guid branchId, string? token)
        => token == "ok" ? new(null) : token?.StartsWith("ok:") == true ? new(Guid.Parse(token[3..])) : null;
}
