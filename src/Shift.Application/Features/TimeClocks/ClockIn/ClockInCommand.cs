using System.Text.Json.Serialization;
using MediatR;
using Shift.Application.Features.TimeClocks.Offline;
using Shift.Domain.Entities;

namespace Shift.Application.Features.TimeClocks.ClockIn;

// Personel işe giriş yapar. UserId CLIENT'tan GELMEZ — token'dan okunur
// (ICurrentUserProvider). Client yalnızca hangi şubede ve hangi yöntemle
// giriş yaptığını bildirir. Method: QR (QrToken şart), Manual ya da Request
// ("Kodu okutamıyorum": onaya düşer, Note isteğe bağlı neden).
public record ClockInCommand(
    Guid BranchId,
    ClockMethod Method,
    string? QrToken = null,
    string? Note = null
) : IRequest<ClockInResult>
{
    // İnternet yokken yapılan giriş (OfflineClockCommand doldurur); istemci yazamaz.
    [JsonIgnore]
    public OfflineStamp? Offline { get; init; }
}

// Sonuç: oluşan puantaj kaydının id'si + giriş anı + geç mi.
// Frontend "09:15'te giriş yaptınız (geç)" gibi gösterir.
public record ClockInResult(
    Guid TimeClockId,
    DateTime CheckInTime,
    bool IsLate
);
