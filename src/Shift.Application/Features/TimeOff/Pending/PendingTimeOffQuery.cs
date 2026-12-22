using MediatR;
using Shift.Application.Features.TimeOff.List;

namespace Shift.Application.Features.TimeOff.Pending;

// Yöneticinin onay kuyruğu: karar verebileceği kişilerin BEKLEYEN (Pending) talepleri.
// Tenant izolasyonu global filter'dan; kişi süzgeci AccessScope'tan.
public record PendingTimeOffQuery() : IRequest<IReadOnlyList<TimeOffListItem>>;