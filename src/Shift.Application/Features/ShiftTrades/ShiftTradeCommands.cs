using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftTrades;

public record CreateShiftTradeCommand(
    Guid TargetUserId, int Scope, Guid? RequesterShiftId, Guid? TargetShiftId, DateOnly? WeekStart, string? Note
) : IRequest<Guid>;
public record RespondShiftTradeCommand(Guid TradeId, bool Accept) : IRequest;
public record CancelShiftTradeCommand(Guid TradeId) : IRequest;
public record DecideShiftTradeCommand(Guid TradeId, bool Approve) : IRequest;

public class CreateShiftTradeValidator : AbstractValidator<CreateShiftTradeCommand>
{
    public CreateShiftTradeValidator()
    {
        RuleFor(x => x.TargetUserId).NotEmpty();
        RuleFor(x => x.Scope).InclusiveBetween(0, 1);
        RuleFor(x => x.RequesterShiftId).NotEmpty().When(x => x.Scope == 0)
            .WithMessage("Takas edeceğin vardiyayı seç.");
        RuleFor(x => x.WeekStart).NotNull().When(x => x.Scope == 1).WithMessage("Hafta seç.");
        RuleFor(x => x.WeekStart!.Value.DayOfWeek).Equal(DayOfWeek.Monday).When(x => x.Scope == 1 && x.WeekStart != null)
            .WithMessage("Hafta başlangıcı Pazartesi olmalı.");
        RuleFor(x => x.Note).MaximumLength(300);
    }
}

public class ShiftTradeHandlers :
    IRequestHandler<CreateShiftTradeCommand, Guid>,
    IRequestHandler<RespondShiftTradeCommand>,
    IRequestHandler<CancelShiftTradeCommand>,
    IRequestHandler<DecideShiftTradeCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ShiftTradeHandlers(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    private Guid Me => _currentUser.GetUserId() ?? throw new UnauthorizedAccessException("Oturum bulunamadı.");

    private async Task<string> NameAsync(Guid id, CancellationToken ct)
        => await _db.Users.Where(u => u.Id == id).Select(u => u.FullName).FirstOrDefaultAsync(ct) ?? "Personel";

    // ── Talep oluştur ──
    public async Task<Guid> Handle(CreateShiftTradeCommand r, CancellationToken ct)
    {
        var me = Me;
        var now = BusinessTime.Now();
        if (r.TargetUserId == me) throw new InvalidOperationException("Kendinle takas yapamazsın.");

        var target = await _db.Users.FirstOrDefaultAsync(u => u.Id == r.TargetUserId && u.IsActive, ct)
            ?? throw new InvalidOperationException("Personel bulunamadı.");
        var myBranches = await _db.UserBranches.Where(ub => ub.UserId == me).Select(ub => ub.BranchId).ToListAsync(ct);
        if (!await _db.UserBranches.AnyAsync(ub => ub.UserId == target.Id && myBranches.Contains(ub.BranchId), ct))
            throw new InvalidOperationException("Bu personelle aynı şubede çalışmıyorsun.");

        var trade = new ShiftTrade
        {
            RequesterUserId = me, TargetUserId = target.Id, Scope = (TradeScope)r.Scope,
            RequesterShiftId = r.Scope == 0 ? r.RequesterShiftId : null,
            TargetShiftId = r.Scope == 0 ? r.TargetShiftId : null,
            WeekStart = r.Scope == 1 ? r.WeekStart : null,
            Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(),
            Status = TradeStatus.AwaitingColleague
        };

        var (fa, fb) = await ShiftTradeRules.LoadSidesAsync(_db, trade, now, ct);
        trade.BranchId = fa[0].BranchId;

        // Aynı vardiya için zaten açık bir takas varsa ikincisi açılmaz.
        var active = await _db.ShiftTrades
            .Where(t => t.Status == TradeStatus.AwaitingColleague || t.Status == TradeStatus.AwaitingManager)
            .ToListAsync(ct);
        var myIds = fa.Concat(fb).Select(s => s.Id).ToHashSet();
        var busy = active.Any(t =>
            (t.Scope == TradeScope.Single
                && ((t.RequesterShiftId != null && myIds.Contains(t.RequesterShiftId.Value))
                    || (t.TargetShiftId != null && myIds.Contains(t.TargetShiftId.Value))))
            || (t.Scope == TradeScope.Week && trade.Scope == TradeScope.Week && t.WeekStart == trade.WeekStart
                && (t.RequesterUserId == me || t.TargetUserId == me || t.RequesterUserId == target.Id || t.TargetUserId == target.Id)));
        if (busy) throw new InvalidOperationException("Bu vardiya için zaten bekleyen bir takas talebi var.");

        await ShiftTradeRules.ValidateConflictsAsync(_db, trade, fa, fb, ct);

        _db.ShiftTrades.Add(trade);
        var myName = await NameAsync(me, ct);
        Notifier.Add(_db, target.Id, NotificationType.TradeRequested,
            $"{myName} seninle {ShiftTradeRules.Describe(trade, fa)} için takas önerdi.", trade.Id, branchId: trade.BranchId);
        await _db.SaveChangesAsync(ct);
        return trade.Id;
    }

    // ── Karşı personel kabul / red ──
    public async Task Handle(RespondShiftTradeCommand r, CancellationToken ct)
    {
        var me = Me;
        var trade = await _db.ShiftTrades.FirstOrDefaultAsync(t => t.Id == r.TradeId, ct)
            ?? throw new KeyNotFoundException("Takas talebi bulunamadı.");
        if (trade.TargetUserId != me) throw new Common.Exceptions.ForbiddenAccessException("Bu talebe yalnızca karşı personel yanıt verebilir.");
        if (trade.Status != TradeStatus.AwaitingColleague)
            throw new InvalidOperationException("Bu talep artık yanıt beklemiyor.");

        var myName = await NameAsync(me, ct);
        trade.ColleagueRespondedAt = DateTime.UtcNow;
        trade.UpdatedAt = DateTime.UtcNow;

        if (!r.Accept)
        {
            trade.Status = TradeStatus.Rejected;
            Notifier.Add(_db, trade.RequesterUserId, NotificationType.TradeRejected,
                $"{myName} takas teklifini kabul etmedi.", trade.Id, branchId: trade.BranchId);
            await _db.SaveChangesAsync(ct);
            return;
        }

        var (fa, fb) = await ShiftTradeRules.LoadSidesAsync(_db, trade, BusinessTime.Now(), ct);
        await ShiftTradeRules.ValidateConflictsAsync(_db, trade, fa, fb, ct);

        trade.Status = TradeStatus.AwaitingManager;
        var reqName = await NameAsync(trade.RequesterUserId, ct);
        Notifier.Add(_db, trade.RequesterUserId, NotificationType.TradeNeedsApproval,
            $"{myName} takas teklifini kabul etti. Yönetici onayı bekleniyor.", trade.Id, branchId: trade.BranchId);
        await Notifier.AddToApproversAsync(_db, trade.BranchId, [trade.RequesterUserId, trade.TargetUserId], Permission.ShiftRequests, NotificationType.TradeNeedsApproval,
            $"{reqName} ve {myName} vardiya takası için onayını bekliyor ({ShiftTradeRules.Describe(trade, fa)}).", trade.Id, ct);
        await _db.SaveChangesAsync(ct);
    }

    // ── Talep eden vazgeçer ──
    public async Task Handle(CancelShiftTradeCommand r, CancellationToken ct)
    {
        var me = Me;
        var trade = await _db.ShiftTrades.FirstOrDefaultAsync(t => t.Id == r.TradeId, ct)
            ?? throw new KeyNotFoundException("Takas talebi bulunamadı.");
        if (trade.RequesterUserId != me) throw new Common.Exceptions.ForbiddenAccessException("Yalnızca talebi açan vazgeçebilir.");
        if (trade.Status is not (TradeStatus.AwaitingColleague or TradeStatus.AwaitingManager))
            throw new InvalidOperationException("Bu talep artık geri çekilemez.");

        trade.Status = TradeStatus.Cancelled;
        trade.UpdatedAt = DateTime.UtcNow;
        Notifier.Add(_db, trade.TargetUserId, NotificationType.TradeRejected,
            $"{await NameAsync(me, ct)} takas teklifinden vazgeçti.", trade.Id, branchId: trade.BranchId);
        await _db.SaveChangesAsync(ct);
    }

    // ── Yönetici kararı: onaylarsa vardiyalar gerçekten el değiştirir ──
    public async Task Handle(DecideShiftTradeCommand r, CancellationToken ct)
    {
        var me = Me;
        var trade = await _db.ShiftTrades.FirstOrDefaultAsync(t => t.Id == r.TradeId, ct)
            ?? throw new KeyNotFoundException("Takas talebi bulunamadı.");
        if (trade.RequesterUserId == me || trade.TargetUserId == me)
            throw new Common.Exceptions.ForbiddenAccessException("Kendi takasını onaylayamazsın.");
        if (trade.Status != TradeStatus.AwaitingManager)
            throw new InvalidOperationException("Bu talep onay beklemiyor (karşı personel henüz kabul etmemiş ya da sonuçlanmış).");

        trade.DecidedByUserId = me;
        trade.DecidedAt = DateTime.UtcNow;
        trade.UpdatedAt = DateTime.UtcNow;

        if (!r.Approve)
        {
            trade.Status = TradeStatus.Rejected;
            foreach (var u in new[] { trade.RequesterUserId, trade.TargetUserId })
                Notifier.Add(_db, u, NotificationType.TradeRejected, "Vardiya takas talebi yönetici tarafından reddedildi.", trade.Id, branchId: trade.BranchId);
            await _db.SaveChangesAsync(ct);
            return;
        }

        // Talep beklerken vardiyalar değişmiş olabilir: sahiplik, durum ve çakışmalar ONAY ANINDA tekrar kontrol edilir.
        var (fa, fb) = await ShiftTradeRules.LoadSidesAsync(_db, trade, BusinessTime.Now(), ct);
        await ShiftTradeRules.ValidateConflictsAsync(_db, trade, fa, fb, ct);

        var now = DateTime.UtcNow;
        // El değiştiren vardiya için açık kalmış havuz talebi ya da "gelebilir misin" sorusu kapanır.
        foreach (var s in fa) await ShiftHandover.CloseOpenAsync(_db, s, trade.TargetUserId, ct);
        foreach (var s in fb) await ShiftHandover.CloseOpenAsync(_db, s, trade.RequesterUserId, ct);
        foreach (var s in fa) { s.UserId = trade.TargetUserId; s.UpdatedAt = now; }
        foreach (var s in fb) { s.UserId = trade.RequesterUserId; s.UpdatedAt = now; }
        trade.Status = TradeStatus.Approved;

        var reqName = await NameAsync(trade.RequesterUserId, ct);
        var tgtName = await NameAsync(trade.TargetUserId, ct);
        var what = ShiftTradeRules.Describe(trade, fa);
        Notifier.Add(_db, trade.RequesterUserId, NotificationType.TradeApproved,
            $"{tgtName} ile takasın onaylandı ({what}).", trade.Id, branchId: trade.BranchId);
        Notifier.Add(_db, trade.TargetUserId, NotificationType.TradeApproved,
            $"{reqName} ile takasın onaylandı ({what}).", trade.Id, branchId: trade.BranchId);
        await _db.SaveChangesAsync(ct);
    }
}
