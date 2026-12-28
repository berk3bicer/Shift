using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Lists;

public record StaffListsQuery(Guid UserId) : IRequest<StaffListsDto>;
// Open: süren liste (çıkış listesi varsa o). Closed: geçmiş, yalnız elle işaretlenen satırlarla.
public record StaffListsDto(StaffListDto? Open, IReadOnlyList<StaffListDto> Closed);
public record StaffListDto(Guid Id, StaffListKind Kind, DateTime StartedAt, DateTime? ClosedAt, string? ClosedByName,
    DateOnly? LeavingOn, IReadOnlyList<StaffListStepDto> Steps);

public record StartStaffListCommand(Guid UserId, StaffListKind Kind, DateOnly? LeavingOn = null) : IRequest<Guid>;
public record SetLeavingOnCommand(Guid Id, DateOnly? LeavingOn) : IRequest;
public record CloseStaffListCommand(Guid Id) : IRequest;
public record DeleteStaffListCommand(Guid Id) : IRequest;   // yalnız açıkken ("Vazgeç")
public record AddListStepCommand(Guid ListId, string Title) : IRequest<Guid>;
public record SetListStepCommand(Guid Id, bool Done) : IRequest;
public record DeleteListStepCommand(Guid Id) : IRequest;

public record ListTemplateQuery(StaffListKind Kind) : IRequest<ListTemplateDto>;
public record ListTemplateDto(IReadOnlyList<ListTemplateItemDto> Items, bool IsSuggested);
public record ListTemplateItemDto(Guid? Id, string? Title, string? Note);
public record SaveListTemplateCommand(StaffListKind Kind, IReadOnlyList<ListTemplateItemDto> Items) : IRequest;

public static class StaffListLimits
{
    public const int MaxSteps = 30;
    public const string TitleMessage = "Satır 2 ile 100 karakter arasında olmalı.";
    public static bool ValidTitle(string? title) => title?.Trim().Length is >= 2 and <= 100;
}

public class StartStaffListValidator : AbstractValidator<StartStaffListCommand>
{
    public StartStaffListValidator()
    {
        RuleFor(x => x.Kind).IsInEnum();
        RuleFor(x => x.LeavingOn).Must(d => d is null || d.Value.Year is >= 2000 and <= 2100).WithMessage("Tarih geçerli değil.");
    }
}

public class SetLeavingOnValidator : AbstractValidator<SetLeavingOnCommand>
{
    public SetLeavingOnValidator()
        => RuleFor(x => x.LeavingOn).Must(d => d is null || d.Value.Year is >= 2000 and <= 2100).WithMessage("Tarih geçerli değil.");
}

public class AddListStepValidator : AbstractValidator<AddListStepCommand>
{
    public AddListStepValidator() => RuleFor(x => x.Title).Must(StaffListLimits.ValidTitle).WithMessage(StaffListLimits.TitleMessage);
}

public class SaveListTemplateValidator : AbstractValidator<SaveListTemplateCommand>
{
    public SaveListTemplateValidator()
    {
        RuleFor(x => x.Kind).IsInEnum();
        RuleFor(x => x.Items).Cascade(CascadeMode.Stop).NotNull()
            .Must(i => i.Count <= StaffListLimits.MaxSteps).WithMessage($"Listede en çok {StaffListLimits.MaxSteps} satır olabilir.")
            .Must(i => i.All(x => StaffListLimits.ValidTitle(x?.Title))).WithMessage(StaffListLimits.TitleMessage)
            .Must(i => i.All(x => x.Note is null || x.Note.Trim().Length <= 200)).WithMessage("Not en çok 200 karakter olabilir.");
    }
}

public class StaffListHandlers(IShiftDbContext db, ICurrentUserProvider currentUser) :
    IRequestHandler<StaffListsQuery, StaffListsDto>, IRequestHandler<StartStaffListCommand, Guid>, IRequestHandler<SetLeavingOnCommand>,
    IRequestHandler<CloseStaffListCommand>, IRequestHandler<DeleteStaffListCommand>, IRequestHandler<AddListStepCommand, Guid>,
    IRequestHandler<SetListStepCommand>, IRequestHandler<DeleteListStepCommand>,
    IRequestHandler<ListTemplateQuery, ListTemplateDto>, IRequestHandler<SaveListTemplateCommand>
{
    public async Task<StaffListsDto> Handle(StaffListsQuery r, CancellationToken ct)
    {
        if (!await db.Users.AnyAsync(u => u.Id == r.UserId, ct)) throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        var me = await AccessScope.LoadAsync(db, currentUser, ct);
        var lists = await db.StaffLists.Where(l => l.UserId == r.UserId)
            .Include(l => l.ClosedByUser).Include(l => l.Steps).ThenInclude(s => s.DoneByUser)
            .AsNoTracking().ToListAsync(ct);
        var auto = await StaffListRules.AutoStepsAsync(db, me, [r.UserId], ct);

        StaffListDto Dto(StaffList l) => new(l.Id, l.Kind, l.StartedAt, l.ClosedAt, l.ClosedByUser?.FullName, l.LeavingOn,
            l.Steps.OrderBy(s => s.SortOrder).ThenBy(s => s.CreatedAt)
                .Select(s => new StaffListStepDto(s.Id, s.Title, s.Note, s.DoneAt != null, s.DoneAt, s.DoneByUser?.FullName, false, null))
                // Kapanmış listede otomatik satır yok: bugünün durumunu geçmişe yazmak yanıltırdı.
                .Concat(l.ClosedAt == null ? auto[r.UserId](l) : [])
                .ToList());

        var open = lists.Where(l => l.ClosedAt == null).OrderByDescending(l => l.Kind).FirstOrDefault();
        return new StaffListsDto(open is null ? null : Dto(open),
            lists.Where(l => l.ClosedAt != null).OrderByDescending(l => l.ClosedAt).Select(Dto).ToList());
    }

    public async Task<Guid> Handle(StartStaffListCommand r, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == r.UserId && u.ErasedAt == null, ct)
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        if (user.Id == currentUser.GetUserId()) throw new InvalidOperationException("Kendi listeni başlatamazsın.");
        var exit = r.Kind == StaffListKind.Exit;
        if (exit && await db.UserRoles.AnyAsync(x => x.UserId == user.Id && x.Role.Type == RoleType.Owner, ct))
            throw new InvalidOperationException("İşletme sahibi için çıkış listesi açılmaz.");
        if (await db.StaffLists.AnyAsync(l => l.UserId == user.Id && l.Kind == r.Kind && l.ClosedAt == null, ct))
            throw new InvalidOperationException("Bu liste zaten açık.");
        var leavingOn = exit ? r.LeavingOn : null;
        if (leavingOn < user.EmploymentStartDate) throw new InvalidOperationException("Son gün işe girişten önce olamaz.");
        var (items, _) = await StaffListRules.TemplateAsync(db, r.Kind, ct);
        var list = StaffListRules.Add(db, user.Id, r.Kind, leavingOn, items);
        await db.SaveChangesAsync(ct);
        return list.Id;
    }

    public async Task Handle(SetLeavingOnCommand r, CancellationToken ct)
    {
        var list = await OpenAsync(r.Id, ct);
        if (list.Kind != StaffListKind.Exit) throw new InvalidOperationException("Son gün yalnız çıkış listesinde yazılır.");
        if (r.LeavingOn < await db.Users.Where(u => u.Id == list.UserId).Select(u => u.EmploymentStartDate).FirstOrDefaultAsync(ct))
            throw new InvalidOperationException("Son gün işe girişten önce olamaz.");
        (list.LeavingOn, list.UpdatedAt) = (r.LeavingOn, DateTime.UtcNow);
        await db.SaveChangesAsync(ct);
    }

    public async Task Handle(CloseStaffListCommand r, CancellationToken ct)
    {
        var list = await OpenAsync(r.Id, ct);
        var closing = new List<StaffList> { list };
        // Ayrılan kişinin yarım kalmış giriş listesi de geçmişe geçer.
        if (list.Kind == StaffListKind.Exit)
            closing.AddRange(await db.StaffLists.Where(l => l.UserId == list.UserId && l.Id != list.Id && l.ClosedAt == null).ToListAsync(ct));
        foreach (var l in closing)
            (l.ClosedAt, l.ClosedByUserId, l.UpdatedAt) = (DateTime.UtcNow, currentUser.GetUserId(), DateTime.UtcNow);
        await db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteStaffListCommand r, CancellationToken ct)
    {
        var list = await OpenAsync(r.Id, ct);
        db.StaffListSteps.RemoveRange(await db.StaffListSteps.Where(s => s.StaffListId == list.Id).ToListAsync(ct));
        db.StaffLists.Remove(list);
        await db.SaveChangesAsync(ct);
    }

    public async Task<Guid> Handle(AddListStepCommand r, CancellationToken ct)
    {
        var list = await OpenAsync(r.ListId, ct);
        var orders = await db.StaffListSteps.Where(s => s.StaffListId == list.Id).Select(s => s.SortOrder).ToListAsync(ct);
        if (orders.Count >= StaffListLimits.MaxSteps)
            throw new InvalidOperationException($"Listede en çok {StaffListLimits.MaxSteps} satır olabilir.");
        var step = new StaffListStep { StaffListId = list.Id, Title = r.Title.Trim(), SortOrder = orders.DefaultIfEmpty(-1).Max() + 1 };
        db.StaffListSteps.Add(step);
        await db.SaveChangesAsync(ct);
        return step.Id;
    }

    public async Task Handle(SetListStepCommand r, CancellationToken ct)
    {
        var step = await StepAsync(r.Id, ct);
        if (r.Done == (step.DoneAt != null)) return; // ilk işaretleyen ve zamanı korunur
        (step.DoneAt, step.DoneByUserId, step.UpdatedAt) = (r.Done ? DateTime.UtcNow : null, r.Done ? currentUser.GetUserId() : null, DateTime.UtcNow);
        await db.SaveChangesAsync(ct);
    }

    public async Task Handle(DeleteListStepCommand r, CancellationToken ct)
    {
        db.StaffListSteps.Remove(await StepAsync(r.Id, ct));
        await db.SaveChangesAsync(ct);
    }

    public async Task<ListTemplateDto> Handle(ListTemplateQuery r, CancellationToken ct)
    {
        var (items, suggested) = await StaffListRules.TemplateAsync(db, r.Kind, ct);
        return new ListTemplateDto(items.Select(i => new ListTemplateItemDto(i.Id, i.Title, i.Note)).ToList(), suggested);
    }

    public async Task Handle(SaveListTemplateCommand r, CancellationToken ct)
    {
        var tenant = await StaffListRules.TenantAsync(db, ct) ?? throw new KeyNotFoundException("İşletme bulunamadı.");
        if (r.Kind == StaffListKind.Entry) tenant.EntryListEdited = true;
        else tenant.ExitListEdited = true;
        db.StaffListTemplateItems.RemoveRange(await db.StaffListTemplateItems.Where(i => i.Kind == r.Kind).ToListAsync(ct));
        db.StaffListTemplateItems.AddRange(r.Items.Select((x, i) => new StaffListTemplateItem
        {
            Kind = r.Kind, Title = x.Title!.Trim(), Note = string.IsNullOrWhiteSpace(x.Note) ? null : x.Note.Trim(), SortOrder = i
        }));
        await db.SaveChangesAsync(ct);
    }

    private async Task<StaffList> OpenAsync(Guid id, CancellationToken ct)
    {
        var list = await db.StaffLists.FirstOrDefaultAsync(l => l.Id == id, ct) ?? throw new KeyNotFoundException("Liste bulunamadı.");
        return list.ClosedAt == null ? list : throw new InvalidOperationException("Kapanmış liste değiştirilemez.");
    }

    private async Task<StaffListStep> StepAsync(Guid id, CancellationToken ct)
    {
        var step = await db.StaffListSteps.FirstOrDefaultAsync(s => s.Id == id, ct) ?? throw new KeyNotFoundException("Satır bulunamadı.");
        await OpenAsync(step.StaffListId, ct);
        return step;
    }
}
