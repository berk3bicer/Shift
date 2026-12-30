using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;

namespace Shift.Application.Features.TimeClocks.Approve;

// Yönetici: "bu geç giriş / erken çıkış haberimdeydi" → bordroda kesinti olmasın.
// Gerçek saat kaydı değişmez; yalnızca ücret vardiya saatine tamamlanır.
public record ApproveTimeClockCommand(
    Guid TimeClockId,
    bool LateApproved,
    bool EarlyLeaveApproved,
    bool CanSelf = true
) : IRequest;

public class ApproveTimeClockValidator : AbstractValidator<ApproveTimeClockCommand>
{
    public ApproveTimeClockValidator()
    {
        RuleFor(x => x.TimeClockId).NotEmpty();
    }
}

public class ApproveTimeClockHandler : IRequestHandler<ApproveTimeClockCommand>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public ApproveTimeClockHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task Handle(ApproveTimeClockCommand request, CancellationToken ct)
    {
        var record = await _db.TimeClocks.FirstOrDefaultAsync(t => t.Id == request.TimeClockId, ct)
            ?? throw new KeyNotFoundException("Puantaj kaydı bulunamadı.");

        // Yönetici kendi puantajını/ücretini etkileyen kaydı onaylayamaz; yalnız işletme sahibi.
        if (!request.CanSelf && record.UserId == _currentUser.GetUserId())
            throw new Shift.Application.Common.Exceptions.ForbiddenAccessException("Kendi kaydını onaylayamazsın; işletme sahibi yapmalı.");

        if (record.CheckOutTime is null)
            throw new InvalidOperationException("Açık kayıt onaylanamaz; önce çıkış yapılmalı.");

        // Dönem kapandıysa bordro donmuş: önce kilit açılmalı (donmuş rakam sessizce değişmesin).
        var day = DateOnly.FromDateTime(record.CheckInTime);
        await PayrollWeek.EnsureEditableAsync(_db, record.UserId, new[] { day }, ct);

        // Geçmişe yalnız gerçekten değişen onay yazılır.
        var times = ((DateTime?)record.CheckInTime, record.CheckOutTime);
        void Log(Shift.Domain.Entities.TimeClockChangeKind kind) => ClockHistory.Add(_db, _currentUser, record, kind, to: times);
        if (request.LateApproved && !record.LateApproved) Log(Shift.Domain.Entities.TimeClockChangeKind.LateInApproved);
        if (request.EarlyLeaveApproved && !record.EarlyLeaveApproved) Log(Shift.Domain.Entities.TimeClockChangeKind.EarlyOutApproved);
        if ((record.LateApproved && !request.LateApproved) || (record.EarlyLeaveApproved && !request.EarlyLeaveApproved))
            Log(Shift.Domain.Entities.TimeClockChangeKind.ApprovalRemoved);

        record.LateApproved = request.LateApproved;
        record.EarlyLeaveApproved = request.EarlyLeaveApproved;
        record.ApprovedByUserId = _currentUser.GetUserId();
        record.ApprovedAt = DateTime.UtcNow;
        record.UpdatedAt = DateTime.UtcNow;
        if (request.LateApproved || request.EarlyLeaveApproved)
            Notifier.Add(_db, record.UserId, Shift.Domain.Entities.NotificationType.ClockApproved,
                $"{record.CheckInTime:dd.MM} tarihli puantajındaki " +
                (request.LateApproved && request.EarlyLeaveApproved ? "geç giriş ve erken çıkış" : request.LateApproved ? "geç giriş" : "erken çıkış") +
                " onaylandı, ücretinden kesilmeyecek.", record.Id, branchId: record.BranchId);
        await _db.SaveChangesAsync(ct);
    }
}
