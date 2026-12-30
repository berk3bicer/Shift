using System.Text.Json.Serialization;
using FluentValidation;
using MediatR;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.TimeClocks.Offline;

namespace Shift.Application.Features.TimeClocks.ClockOut;

// Personel çıkış yapar. Hiçbir parametre almaz — kim olduğu token'dan gelir,
// hangi kaydı kapatacağı da "o kişinin açık kaydı" olarak otomatik bulunur.
// Açık kayıt tekil olduğu için (ClockIn bunu garanti ediyor) belirsizlik yok.
// QrToken: şubenin dönen kodu (QR ile çıkışta dolu; panel düğmesinde boş).
// Request: "Kodu okutamıyorum" → onaya düşer, Note isteğe bağlı neden.
public record ClockOutCommand(string? QrToken = null, bool Request = false, string? Note = null) : IRequest<ClockOutResult>
{
    // Okutmada kod önceden doğrulandıysa (ya da biletle gelindiyse) kaynağı; istemci yazamaz.
    [JsonIgnore]
    public ClockQrSource? Code { get; init; }

    // İnternet yokken yapılan çıkış (OfflineClockCommand doldurur); istemci yazamaz.
    [JsonIgnore]
    public OfflineStamp? Offline { get; init; }
}

public class ClockOutValidator : AbstractValidator<ClockOutCommand>
{
    public ClockOutValidator()
    {
        RuleFor(x => x.Note).MaximumLength(ClockRequests.NoteLength)
            .WithMessage($"Not en fazla {ClockRequests.NoteLength} karakter olabilir.");
    }
}

// Sonuç: kapatılan kayıt + çalışılan toplam süre (dakika).
// Frontend "8 sa 15 dk çalıştınız" gibi gösterir.
public record ClockOutResult(
    Guid TimeClockId,
    DateTime CheckInTime,
    DateTime CheckOutTime,
    double WorkedMinutes,
    int? LateLeaveMinutes // vardiya bitiminden sonra, yönetici onayı bekleyen dakika
);