using System.Globalization;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ScheduleTemplates;

public record ScheduleTemplateDto(Guid Id, string Name, int ShiftCount, int PersonCount, int OpenCount, decimal Hours);

public record ListScheduleTemplatesQuery(Guid BranchId) : IRequest<IReadOnlyList<ScheduleTemplateDto>>;

// Haftadaki vardiyaları şablon olarak kaydeder. TemplateId verilirse o şablonun içeriğini ve adını yeniler.
public record SaveScheduleTemplateCommand(Guid BranchId, DateOnly WeekStart, string Name, Guid? TemplateId = null) : IRequest<Guid>;
public record RenameScheduleTemplateCommand(Guid Id, string Name) : IRequest;
public record DeleteScheduleTemplateCommand(Guid Id) : IRequest;

// Şablonu seçilen haftaya TASLAK olarak açar. Yayınlamak ayrı adım.
public record ApplyScheduleTemplateCommand(Guid Id, DateOnly WeekStart) : IRequest<FillResult>;

public class SaveScheduleTemplateValidator : AbstractValidator<SaveScheduleTemplateCommand>
{
    public SaveScheduleTemplateValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.WeekStart.DayOfWeek).Equal(DayOfWeek.Monday).WithMessage("Hafta Pazartesi ile başlamalı.");
        RuleFor(x => x.Name).TemplateName();
    }
}

public class RenameScheduleTemplateValidator : AbstractValidator<RenameScheduleTemplateCommand>
{
    public RenameScheduleTemplateValidator() => RuleFor(x => x.Name).TemplateName();
}

public class ApplyScheduleTemplateValidator : AbstractValidator<ApplyScheduleTemplateCommand>
{
    public ApplyScheduleTemplateValidator()
        => RuleFor(x => x.WeekStart.DayOfWeek).Equal(DayOfWeek.Monday).WithMessage("Hafta Pazartesi ile başlamalı.");
}

internal static class TemplateNameRule
{
    public static void TemplateName<T>(this IRuleBuilder<T, string> rule) => rule
        .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Şablona bir ad ver.")
        .MaximumLength(60).WithMessage("Şablon adı en çok 60 karakter olabilir.");
}

public class ScheduleTemplateHandlers :
    IRequestHandler<ListScheduleTemplatesQuery, IReadOnlyList<ScheduleTemplateDto>>,
    IRequestHandler<SaveScheduleTemplateCommand, Guid>,
    IRequestHandler<RenameScheduleTemplateCommand>,
    IRequestHandler<DeleteScheduleTemplateCommand>,
    IRequestHandler<ApplyScheduleTemplateCommand, FillResult>
{
    public const int MaxPerBranch = 30;
    private static readonly CompareInfo Turkish = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;

    private readonly IShiftDbContext _db;
    private readonly IShiftRuleChecker _rules;
    private readonly ICurrentUserProvider _currentUser;

    public ScheduleTemplateHandlers(IShiftDbContext db, IShiftRuleChecker rules, ICurrentUserProvider currentUser)
    {
        _db = db;
        _rules = rules;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<ScheduleTemplateDto>> Handle(ListScheduleTemplatesQuery q, CancellationToken ct)
    {
        var templates = await _db.ScheduleTemplates.AsNoTracking().Include(t => t.Items)
            .Where(t => t.BranchId == q.BranchId).OrderBy(t => t.Name).ToListAsync(ct);
        return templates.Select(t => new ScheduleTemplateDto(t.Id, t.Name, t.Items.Count,
            t.Items.Where(i => i.UserId != null).Select(i => i.UserId).Distinct().Count(),
            t.Items.Count(i => i.UserId == null),
            t.Items.Sum(i => i.Minutes) / 60m)).ToList();
    }

    public async Task<Guid> Handle(SaveScheduleTemplateCommand r, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == r.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");

        var from = r.WeekStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(7);
        var shifts = await _db.Shifts.Where(s => s.BranchId == r.BranchId && s.StartTime >= from && s.StartTime < to).ToListAsync(ct);
        if (shifts.Count == 0) throw new InvalidOperationException("Bu haftada kaydedilecek vardiya yok.");

        var name = await FreeNameAsync(r.BranchId, r.Name, r.TemplateId, ct);
        ScheduleTemplate template;
        if (r.TemplateId is { } id)
        {
            template = await _db.ScheduleTemplates.Include(t => t.Items)
                .FirstOrDefaultAsync(t => t.Id == id && t.BranchId == r.BranchId, ct) ?? throw NotFound();
            _db.ScheduleTemplateItems.RemoveRange(template.Items);
            template.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            if (await _db.ScheduleTemplates.CountAsync(t => t.BranchId == r.BranchId, ct) >= MaxPerBranch)
                throw new InvalidOperationException($"Bir şubede en çok {MaxPerBranch} şablon olabilir. Kullanmadığın birini sil.");
            _db.ScheduleTemplates.Add(template = new ScheduleTemplate { BranchId = r.BranchId });
        }
        template.Name = name;

        _db.ScheduleTemplateItems.AddRange(shifts.Select(s => new ScheduleTemplateItem
        {
            TemplateId = template.Id,
            Day = (s.StartTime.Date - from).Days,
            StartTime = TimeOnly.FromDateTime(s.StartTime),
            Minutes = (int)(s.EndTime - s.StartTime).TotalMinutes,
            PositionId = s.PositionId,
            UserId = s.UserId
        }));
        await _db.SaveChangesAsync(ct);
        return template.Id;
    }

    public async Task Handle(RenameScheduleTemplateCommand r, CancellationToken ct)
    {
        var template = await _db.ScheduleTemplates.FirstOrDefaultAsync(t => t.Id == r.Id, ct) ?? throw NotFound();
        template.Name = await FreeNameAsync(template.BranchId, r.Name, template.Id, ct);
        template.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteScheduleTemplateCommand r, CancellationToken ct)
    {
        var template = await _db.ScheduleTemplates.Include(t => t.Items).FirstOrDefaultAsync(t => t.Id == r.Id, ct) ?? throw NotFound();
        _db.ScheduleTemplates.Remove(template);   // öğeleri de siler; açılmış vardiyalara dokunmaz
        await _db.SaveChangesAsync(ct);
    }

    public async Task<FillResult> Handle(ApplyScheduleTemplateCommand r, CancellationToken ct)
    {
        var template = await _db.ScheduleTemplates.AsNoTracking().Include(t => t.Items)
            .FirstOrDefaultAsync(t => t.Id == r.Id, ct) ?? throw NotFound();
        var monday = r.WeekStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var items = template.Items.Select(i =>
        {
            var start = monday.AddDays(i.Day).Add(i.StartTime.ToTimeSpan());
            return new FillItem(i.PositionId, i.UserId, start, start.AddMinutes(i.Minutes));
        }).ToList();
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        return await WeekFiller.FillAsync(_db, _rules, me.IsOwner, template.BranchId, items, ct);
    }

    private async Task<string> FreeNameAsync(Guid branchId, string name, Guid? self, CancellationToken ct)
    {
        name = name.Trim();
        var others = await _db.ScheduleTemplates.Where(t => t.BranchId == branchId && t.Id != self).Select(t => t.Name).ToListAsync(ct);
        if (others.Any(o => Turkish.Compare(o, name, CompareOptions.IgnoreCase) == 0))
            throw new InvalidOperationException($"\"{name}\" adında bir şablon zaten var.");
        return name;
    }

    private static KeyNotFoundException NotFound() => new("Şablon bulunamadı.");
}
