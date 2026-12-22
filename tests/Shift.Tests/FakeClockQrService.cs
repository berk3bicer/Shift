using Shift.Application.Common.Interfaces;

namespace Shift.Tests;

// Testlerde QR imzası yerine basit kural: token "ok" ise geçerli.
public class FakeClockQrService : IClockQrService
{
    public ClockQrToken Issue(Guid branchId) => new("ok", 20, 20);
    public bool Validate(Guid branchId, string? token) => token == "ok";
}
