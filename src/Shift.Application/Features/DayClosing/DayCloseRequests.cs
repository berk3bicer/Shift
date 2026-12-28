using FluentValidation;
using MediatR;

namespace Shift.Application.Features.DayClosing;

public record DayCloseQuery(Guid BranchId, DateOnly Date) : IRequest<DayCloseDto>;

// Son 14 günün kapanışları, yeniden eskiye.
public record DayCloseHistoryQuery(Guid BranchId) : IRequest<IReadOnlyList<DayHistoryDto>>;

public record CloseDayCommand(Guid BranchId, DateOnly Date, string? Note = null, bool CarryTasks = false) : IRequest<CloseDayResult>;

public record ReopenDayCommand(Guid Id) : IRequest;

public record CloseDayResult(Guid Id);

public record DayCloseDto(DateOnly Date, bool IsToday, bool CanClose, int OpenCount, ClosedDayDto? Closed, IReadOnlyList<DayItemDto> Items);

public record ClosedDayDto(Guid Id, string? ByName, DateTime At, string? Note, int CarriedCount, int OpenCount, bool CanReopen,
    IReadOnlyList<DayItemDto> Items);

public record DayItemDto(string Key, int Count, bool Ok, IReadOnlyList<DayRowDto> Rows,
    bool? Published, int? DraftCount, int? OpenShiftCount, string? FirstStart, int? People);

public record DayRowDto(Guid? Id, string Text, string? Detail);

public record DayHistoryDto(DateOnly Date, bool Closed, Guid? Id, string? ByName, DateTime? At, int? OpenCount);

public class CloseDayValidator : AbstractValidator<CloseDayCommand>
{
    public CloseDayValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.Note).MaximumLength(1000).WithMessage("Not en çok 1000 karakter olabilir.");
    }
}
