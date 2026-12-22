using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Overtime.Approvals;

// Bir personelin bir haftadaki fazla mesaisini onayla / onayı kaldır.
public record SetOvertimeApprovalCommand(Guid UserId, DateOnly WeekStart, bool Approved, bool CanSelf = true) : IRequest;

public class SetOvertimeApprovalValidator : AbstractValidator<SetOvertimeApprovalCommand>
{
    public SetOvertimeApprovalValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.WeekStart).Must(d => d.DayOfWeek == DayOfWeek.Monday)
            .WithMessage("Hafta başlangıcı Pazartesi olmalı.");
    }
}

public class SetOvertimeApprovalHandler : IRequestHandler<SetOvertimeApprovalCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public SetOvertimeApprovalHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(SetOvertimeApprovalCommand request, CancellationToken ct)
    {
        // Yönetici kendi puantajını/ücretini etkileyen kaydı onaylayamaz; yalnız işletme sahibi.
        if (!request.CanSelf && request.UserId == _currentUser.GetUserId())
            throw new Shift.Application.Common.Exceptions.ForbiddenAccessException("Kendi kaydını onaylayamazsın; işletme sahibi yapmalı.");

        if (!await _db.Users.AnyAsync(u => u.Id == request.UserId, ct))
            throw new KeyNotFoundException("Kullanıcı bulunamadı.");

        // Donmuş dönemin onayı değiştirilemez (kapalı bordro sabit kalmalı).
        var weekEnd = request.WeekStart.AddDays(6);
        // Ay sınırında bölünen haftanın yalnız bir kısmı kapalıysa kalan kısım onaylanabilmeli
        // (yoksa sonraki ay hiç kapanamaz). Kapalı kısımda fazla mesai varsa onay geri alınamaz.
        var lockedParts = await _db.OvertimeRecords
            .Where(o => o.UserId == request.UserId && o.IsLocked
                && o.PeriodStart <= weekEnd && o.PeriodEnd >= request.WeekStart)
            .ToListAsync(ct);
        var weekFullyLocked = Enumerable.Range(0, 7).Select(i => request.WeekStart.AddDays(i))
            .All(d => lockedParts.Any(o => o.PeriodStart <= d && o.PeriodEnd >= d));
        var lockedOvertime = lockedParts.Any(o =>
            o.Weeks.Any(w => w.WeekStart == request.WeekStart && w.OvertimeHours > 0));
        if (weekFullyLocked || (!request.Approved && lockedOvertime))
            throw new InvalidOperationException("Bu haftanın bordrosu kapalı. Önce kilidi açın.");

        var existing = await _db.OvertimeApprovals.FirstOrDefaultAsync(
            a => a.UserId == request.UserId && a.WeekStart == request.WeekStart, ct);

        if (request.Approved && existing is null)
        {
            _db.OvertimeApprovals.Add(new OvertimeApproval
            {
                UserId = request.UserId,
                WeekStart = request.WeekStart,
                ApprovedByUserId = _currentUser.GetUserId() ?? Guid.Empty,
                ApprovedAt = DateTime.UtcNow
            });
        }
        if (request.Approved && existing is null)
            Notifier.Add(_db, request.UserId, NotificationType.OvertimeApproved,
                $"{request.WeekStart:dd.MM} haftasındaki fazla mesain onaylandı.", null);
        if (!request.Approved && existing is not null)
        {
            _db.OvertimeApprovals.Remove(existing);
        }
        await _db.SaveChangesAsync(ct);
    }
}
