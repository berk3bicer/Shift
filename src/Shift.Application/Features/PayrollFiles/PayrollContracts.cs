using FluentValidation;
using MediatR;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Domain.Entities;

namespace Shift.Application.Features.PayrollFiles;

// Bordro programı dosyası. Yüklenen dosya yalnız bellekte işlenir: saklanmaz, loglanmaz,
// hücre içeriği hata mesajına yazılmaz. Saklanan yalnız sütun eşleştirmesidir.
public record PayrollFileQuery(DateOnly Month, Guid? BranchId = null) : IRequest<PayrollFileDto>;
public record SetPayrollPeopleCommand(IReadOnlyList<PayrollPersonSetting> Items) : IRequest;
public record ReadPayrollFileQuery(byte[] Content, string FileName, string? Sheet = null, int? HeaderRow = null, int? FirstRow = null)
    : IRequest<PayrollReadDto>;
public record PreviewPayrollFileQuery(byte[] Content, string FileName, PayrollFillRequest Options) : IRequest<PayrollPreviewDto>;
public record FillPayrollFileCommand(byte[] Content, string FileName, PayrollFillRequest Options) : IRequest<PayrollDownload>;
public record PreviewZirveQuery(DateOnly Month, Guid? BranchId = null, IReadOnlyList<Guid>? Exclude = null) : IRequest<PayrollPreviewDto>;
public record ZirveFileQuery(DateOnly Month, Guid? BranchId = null, IReadOnlyList<Guid>? Exclude = null) : IRequest<PayrollDownload>;
public record DeletePayrollLayoutCommand(Guid Id) : IRequest;

// Code: null = dokunma, "" = sil. Basis ve EndDate: null = dokunma.
public record PayrollPersonSetting(Guid UserId, string? Code = null, PayrollBasis? Basis = null, DateOnly? EndDate = null);

public record PayrollFillRequest(
    DateOnly Month, int HeaderRow, int FirstRow, Dictionary<int, string> Columns,
    Guid? BranchId = null, string? Sheet = null, DayCodes? DayCodes = null, bool WriteZeros = false,
    string DecimalSeparator = ",", Dictionary<int, RowChoice>? Rows = null, IReadOnlyList<Guid>? Exclude = null);

public record PayrollFileDto(
    DateOnly Month, bool Ended, bool Closed, IReadOnlyList<PayrollPersonDto> People, IReadOnlyList<PayrollLayoutDto> Mappings);
public record PayrollPersonDto(
    Guid UserId, string Name, string? Position, string? Code, int WorkedDays, PayrollBasis Basis, int BlankDays,
    IReadOnlyList<string> Issues, bool Uncertain, IReadOnlyDictionary<string, object> Days,
    bool Active, DateOnly? EndDate, DateOnly? SuggestedEndDate);
public record PayrollLayoutDto(Guid Id, string Name);

public record PayrollReadDto(
    string Kind, IReadOnlyList<string> Sheets, string Sheet, int HeaderRow, int FirstRow, IReadOnlyList<PayrollColumnDto> Columns,
    Guid? MappingId, string? MappingName, DayCodes? DayCodes, bool WriteZeros, string DecimalSeparator, string? LooksLike);
public record PayrollColumnDto(int Index, string Letter, string Header, string Sample, PayrollSuggestion? Suggestion);
public record PayrollSuggestion(string Field, bool Sure);

public record PayrollPreviewDto(
    IReadOnlyList<PayrollPreviewColumn> Columns, IReadOnlyList<PayrollPreviewRow> Rows, IReadOnlyList<PayrollName> MissingPeople,
    IReadOnlyList<string> Warnings, IReadOnlyList<PayrollBlocker> Blockers, string? MonthMismatch = null)
{
    public bool CanDownload => Blockers.Count == 0;
}
public record PayrollPreviewColumn(int Index, string Letter, string Header, string Field);
public record PayrollPreviewRow(
    int Row, string Label, Guid? UserId, string? Name, bool NameDiffers, string? Note, string? SuggestedCode, bool Stale, string? Action, PayrollSummary? Summary,
    IReadOnlyDictionary<int, string> Current, IReadOnlyDictionary<int, object?> Values);
// Unassigned: dosyada satırı olabilir ama henüz seçilmedi.
public record PayrollName(Guid UserId, string Name, string? Position, string? Code, int WorkedDays, bool Unassigned);
public record PayrollSummary(int Worked, decimal Leave, int Absent, decimal Overtime);
public record PayrollBlocker(string Text, IReadOnlyList<Guid> UserIds, string Kind);
public record PayrollDownload(byte[] Content, string FileName);

// Saklanan düzen.
public record PayrollLayoutSettings(
    string? Sheet, int HeaderRow, int FirstRow, Dictionary<int, string> Columns, DayCodes? DayCodes, bool WriteZeros, string DecimalSeparator);

public class PayrollFileValidator : AbstractValidator<PayrollFileQuery>
{
    public PayrollFileValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class PreviewZirveValidator : AbstractValidator<PreviewZirveQuery>
{
    public PreviewZirveValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class ZirveFileValidator : AbstractValidator<ZirveFileQuery>
{
    public ZirveFileValidator() => RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
}

public class SetPayrollPeopleValidator : AbstractValidator<SetPayrollPeopleCommand>
{
    public SetPayrollPeopleValidator()
    {
        RuleFor(x => x.Items).NotEmpty().WithMessage("Kişi seç.")
            .Must(i => i is null || i.Count <= 500 && i.Select(x => x.UserId).Distinct().Count() == i.Count).WithMessage("Kişi listesi geçersiz.");
        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.Code).Must(c => c is null || c.Trim().Length <= PayrollCodes.MaxLength)
                .WithMessage($"Personel numarası en çok {PayrollCodes.MaxLength} karakter olabilir.")
                .Must(c => !PayrollCodes.IsTckn(c)).WithMessage(PayrollCodes.TcknMessage);
            item.RuleFor(i => i.Basis).IsInEnum().WithMessage("Seçim geçersiz.");
        });
    }
}

public class PayrollFillRequestValidator : AbstractValidator<PayrollFillRequest>
{
    public PayrollFillRequestValidator()
    {
        RuleFor(x => x.Month).Must(PayrollMonth.Valid).WithMessage(PayrollMonth.InvalidMessage);
        RuleFor(x => x.HeaderRow).InclusiveBetween(1, SheetDocument.MaxRows).WithMessage("Başlık satırını seç.");
        RuleFor(x => x.FirstRow).InclusiveBetween(1, SheetDocument.MaxRows).WithMessage("İlk kişi satırını seç.");
        RuleFor(x => x.Columns).Must(c => c is { Count: > 0 and <= SheetDocument.MaxColumns }
            && c.All(x => x.Key is >= 0 and < SheetDocument.MaxColumns && PayrollFields.Known(x.Value))).WithMessage("Sütun seçimi geçersiz.");
        RuleFor(x => x.Rows).Must(r => r is null || r.Count <= SheetDocument.MaxRows && r.Values.All(v =>
            v is not null && (v.UserId is not null ? v.Action is null : v.Action is null or RowChoice.Clear or RowChoice.Keep))).WithMessage("Satır seçimi geçersiz.");
        RuleFor(x => x.DecimalSeparator).Must(s => s is "," or ".").WithMessage("Ondalık ayracı virgül ya da nokta olmalı.");
    }
}

public class PreviewPayrollFileValidator : AbstractValidator<PreviewPayrollFileQuery>
{
    public PreviewPayrollFileValidator() => RuleFor(x => x.Options).NotNull().SetValidator(new PayrollFillRequestValidator());
}

public class FillPayrollFileValidator : AbstractValidator<FillPayrollFileCommand>
{
    public FillPayrollFileValidator() => RuleFor(x => x.Options).NotNull().SetValidator(new PayrollFillRequestValidator());
}

public class ReadPayrollFileValidator : AbstractValidator<ReadPayrollFileQuery>
{
    public ReadPayrollFileValidator()
    {
        RuleFor(x => x.HeaderRow).InclusiveBetween(1, SheetDocument.MaxRows).WithMessage("Başlık satırı geçersiz.");
        RuleFor(x => x.FirstRow).InclusiveBetween(1, SheetDocument.MaxRows).WithMessage("İlk kişi satırı geçersiz.");
    }
}
