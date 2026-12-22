using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Features.ChecklistRuns.Get;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ChecklistRuns.Logbook;

// Hijyen defteri: deftere yazılan listelerin bir şubedeki tarih aralıklı dökümü (yazdırılabilir).
public record LogbookQuery(Guid BranchId, DateOnly From, DateOnly To) : IRequest<LogbookDto>;

public record LogbookDto(string BusinessName, string BranchName, string? BranchAddress, IReadOnlyList<LogbookRunDto> Runs);

public record LogbookRunDto(
    Guid RunId, Guid ChecklistId, string Name, int Type, DateOnly Day, DateTime? CompletedAt,
    IReadOnlyList<LogbookItemDto> Items);

public record LogbookItemDto(
    string Text, int Kind, string? Unit, decimal? Min, decimal? Max, bool IsChecked, bool IsSkipped, string? Note,
    string? ByName, DateTime? At, int PhotoCount, IReadOnlyList<ChecklistReadingDto> Readings);

public class LogbookValidator : AbstractValidator<LogbookQuery>
{
    public LogbookValidator()
    {
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From).WithMessage("Bitiş tarihi başlangıçtan önce olamaz.");
        RuleFor(x => x).Must(x => x.To.DayNumber - x.From.DayNumber <= 92).WithMessage("En çok üç aylık döküm alınabilir.");
    }
}

public class LogbookHandler : IRequestHandler<LogbookQuery, LogbookDto>
{
    private readonly IShiftDbContext _db;

    public LogbookHandler(IShiftDbContext db) => _db = db;

    public async Task<LogbookDto> Handle(LogbookQuery request, CancellationToken ct)
    {
        var branch = await _db.Branches.Where(b => b.Id == request.BranchId)
            .Select(b => new { b.Name, b.Address, Business = _db.Tenants.Where(t => t.Id == b.TenantId).Select(t => t.Name).First() })
            .FirstOrDefaultAsync(ct) ?? throw new InvalidOperationException("Şube bulunamadı.");

        var runs = await _db.ChecklistRuns.AsNoTracking()
            .Where(r => r.BranchId == request.BranchId && r.InLogbook && r.RunDate >= request.From && r.RunDate <= request.To)
            .OrderBy(r => r.RunDate).ThenBy(r => r.Type).ThenBy(r => r.ChecklistName)
            .Select(r => new
            {
                r.Id, r.ChecklistId, r.ChecklistName, r.Type, r.RunDate, r.CompletedAt,
                Items = r.Items.OrderBy(i => i.SortOrder).Select(i => new
                {
                    i.Id, i.Text, i.Kind, i.Unit, i.Min, i.Max, i.IsChecked, i.IsSkipped, i.Note, i.CheckedAt,
                    By = i.CheckedByUser != null ? i.CheckedByUser.FullName : null
                }).ToList()
            }).ToListAsync(ct);

        var itemIds = runs.SelectMany(r => r.Items).Select(i => i.Id).ToList();
        var readings = await ChecklistReadings.LoadAsync(_db, itemIds, ct);
        var photos = await _db.Attachments
            .Where(a => a.OwnerType == AttachmentOwnerType.ChecklistRunItem && itemIds.Contains(a.OwnerId))
            .GroupBy(a => a.OwnerId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, ct);

        return new LogbookDto(branch.Business, branch.Name, branch.Address, runs.Select(r => new LogbookRunDto(
            r.Id, r.ChecklistId, r.ChecklistName, (int)r.Type, r.RunDate, r.CompletedAt,
            r.Items.Select(i => new LogbookItemDto(i.Text, (int)i.Kind, i.Unit, i.Min, i.Max, i.IsChecked, i.IsSkipped, i.Note,
                i.By, i.CheckedAt, photos.GetValueOrDefault(i.Id), readings[i.Id].ToList())).ToList())).ToList());
    }
}

public static class ChecklistReadings
{
    // Maddelerin bütün ölçümleri, eskiden yeniye.
    public static async Task<ILookup<Guid, ChecklistReadingDto>> LoadAsync(IShiftDbContext db, List<Guid> itemIds, CancellationToken ct)
        => (await db.ChecklistReadings.AsNoTracking().Where(r => itemIds.Contains(r.ChecklistRunItemId))
            .OrderBy(r => r.CreatedAt)
            .Select(r => new
            {
                r.ChecklistRunItemId,
                Dto = new ChecklistReadingDto(r.Value, r.IsOut, r.Correction, r.User != null ? r.User.FullName : null, r.CreatedAt)
            }).ToListAsync(ct)).ToLookup(r => r.ChecklistRunItemId, r => r.Dto);
}
