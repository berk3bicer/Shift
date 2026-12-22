using FluentValidation;
using MediatR;

namespace Shift.Application.Features.Shifts.PublishWeek;

// Bir şubenin belirli tarih aralığındaki TÜM Draft vardiyalarını topluca yayınlar.
// Gerçek senaryo: yönetici haftayı tek tek değil, topluca yayınlar.
public record PublishWeekCommand(
    Guid BranchId,
    DateTime RangeStart,
    DateTime RangeEnd,
    string? LaborReason = null   // kanun uyarısı varsa zorunlu; gerekçesiz uyarıların hepsine yazılır
) : IRequest<PublishWeekResult>;

// Kaç vardiya yayınlandı, kaç personele bildirim gitti.
public record PublishWeekResult(int PublishedCount, int NotifiedUserCount);

public class PublishWeekValidator : AbstractValidator<PublishWeekCommand>
{
    public PublishWeekValidator()
    {
        RuleFor(x => x.LaborReason).MaximumLength(300).WithMessage("Gerekçe en çok 300 karakter olabilir.");
    }
}
