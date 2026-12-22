using System.Globalization;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ScheduleTemplates;

// Elde hiç vardiya yokken haftayı ihtiyaçtan kurar: "her gün sabah 2 barista, akşam 1 kasiyer".
// Hepsi kişisiz (açık) taslak olur; aynı düzen şablon olarak da kaydedilir ki sonraki haftalarda kullanılsın.
public record PlanWeekCommand(Guid BranchId, DateOnly WeekStart, string Name, IReadOnlyList<PlanItem> Items) : IRequest<FillResult>;

public record PlanItem(int Day, TimeOnly StartTime, int Minutes, Guid PositionId, int Count);

public class PlanWeekValidator : AbstractValidator<PlanWeekCommand>
{
    public const int MaxShifts = 300;

    public PlanWeekValidator()
    {
        RuleFor(x => x.BranchId).NotEmpty();
        RuleFor(x => x.WeekStart.DayOfWeek).Equal(DayOfWeek.Monday).WithMessage("Hafta Pazartesi ile başlamalı.");
        RuleFor(x => x.Name).TemplateName();
        RuleFor(x => x.Items).NotEmpty().WithMessage("Eklenecek vardiya yok.")
            .Must(i => i is null || i.Sum(x => (long)x.Count) <= MaxShifts).WithMessage($"Bir haftaya en çok {MaxShifts} vardiya eklenebilir.");
        RuleForEach(x => x.Items).ChildRules(i =>
        {
            i.RuleFor(x => x.Day).InclusiveBetween(0, 6).WithMessage("Gün geçersiz.");
            i.RuleFor(x => x.Minutes).InclusiveBetween(30, 16 * 60).WithMessage("Vardiya süresi 30 dakika ile 16 saat arasında olmalı.");
            i.RuleFor(x => x.Count).InclusiveBetween(1, 20).WithMessage("Kişi sayısı 1 ile 20 arasında olmalı.");
        });
    }
}

public class PlanWeekHandler : IRequestHandler<PlanWeekCommand, FillResult>
{
    private static readonly CompareInfo Turkish = CultureInfo.GetCultureInfo("tr-TR").CompareInfo;

    private readonly IShiftDbContext _db;
    private readonly IShiftRuleChecker _rules;
    private readonly ICurrentUserProvider _currentUser;

    public PlanWeekHandler(IShiftDbContext db, IShiftRuleChecker rules, ICurrentUserProvider currentUser)
    {
        _db = db;
        _rules = rules;
        _currentUser = currentUser;
    }

    public async Task<FillResult> Handle(PlanWeekCommand r, CancellationToken ct)
    {
        if (!await _db.Branches.AnyAsync(b => b.Id == r.BranchId, ct))
            throw new InvalidOperationException("Şube bulunamadı.");
        var positionIds = r.Items.Select(i => i.PositionId).Distinct().ToList();
        if (await _db.Positions.CountAsync(p => positionIds.Contains(p.Id) && p.IsActive, ct) != positionIds.Count)
            throw new InvalidOperationException("Pozisyon bulunamadı.");

        // İçinde bulunulan hafta seçildiyse geçmiş günlere vardiya açılmaz; şablonda hepsi durur.
        var today = DateOnly.FromDateTime(BusinessTime.Now());
        var all = r.Items.SelectMany(i => Enumerable.Repeat(i, i.Count)).ToList();
        var fill = all.Where(i => r.WeekStart.AddDays(i.Day) >= today).Select(i =>
        {
            var start = r.WeekStart.AddDays(i.Day).ToDateTime(i.StartTime, DateTimeKind.Utc);
            return new FillItem(i.PositionId, null, start, start.AddMinutes(i.Minutes));
        }).ToList();
        if (fill.Count == 0) throw new InvalidOperationException("Seçtiğin günler geçti. Gelecek haftayı seç.");

        var names = await _db.ScheduleTemplates.Where(t => t.BranchId == r.BranchId).Select(t => t.Name).ToListAsync(ct);
        if (names.Count < ScheduleTemplateHandlers.MaxPerBranch)   // yer yoksa hafta yine kurulur, yalnız şablon saklanmaz
        {
            var name = r.Name.Trim();
            for (var n = 2; names.Any(o => Turkish.Compare(o, name, CompareOptions.IgnoreCase) == 0); n++) name = $"{r.Name.Trim()} {n}";
            var template = new ScheduleTemplate { BranchId = r.BranchId, Name = name };
            _db.ScheduleTemplates.Add(template);
            _db.ScheduleTemplateItems.AddRange(all.Select(i => new ScheduleTemplateItem
            {
                TemplateId = template.Id, Day = i.Day, StartTime = i.StartTime, Minutes = i.Minutes, PositionId = i.PositionId
            }));
            await _db.SaveChangesAsync(ct);
        }

        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        return await WeekFiller.FillAsync(_db, _rules, me.IsOwner, r.BranchId, fill, ct);
    }
}
