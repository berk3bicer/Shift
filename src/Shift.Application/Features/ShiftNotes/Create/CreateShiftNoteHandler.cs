using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.ShiftNotes.Create;

public class CreateShiftNoteHandler
    : IRequestHandler<CreateShiftNoteCommand, CreateShiftNoteResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public CreateShiftNoteHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<CreateShiftNoteResult> Handle(
        CreateShiftNoteCommand request, CancellationToken ct)
    {
        // FK güvenliği: şube bu tenant'a ait mi? (global filter altında)
        var branchExists = await _db.Branches.AnyAsync(b => b.Id == request.BranchId, ct);
        if (!branchExists)
            throw new InvalidOperationException("Şube bulunamadı.");

        var author = _currentUser.GetUserId();
        var tracked = NoteRules.Tracked.Contains(request.Category);
        var subject = tracked && !string.IsNullOrWhiteSpace(request.Subject) ? request.Subject.Trim() : null;
        var note = new ShiftNote
        {
            // TenantId YOK — interceptor damgalar.
            BranchId = request.BranchId,
            NoteDate = request.NoteDate ?? await WorkingDayAsync(author, request.BranchId, ct),
            Content = request.Content?.Trim() ?? "",
            Category = request.Category,
            Subject = subject,
            ManagersOnly = request.ManagersOnly,
            CreatedByUserId = author   // kim bıraktı — token'dan
        };

        await ShiftNoteWriter.AddAsync(_db, note, ct);
        await _db.SaveChangesAsync(ct);

        return new CreateShiftNoteResult(note.Id, note.NoteDate);
    }

    // Gece yarısını geçen kapanışta yazılan not, vardiyanın başladığı güne aittir.
    private async Task<DateOnly> WorkingDayAsync(Guid? userId, Guid branchId, CancellationToken ct)
    {
        var now = BusinessTime.Now();
        var today = now.Date;
        var since = now.AddHours(-2);
        var night = now.Hour < 6 && await _db.Shifts.AnyAsync(s => s.UserId == userId && s.BranchId == branchId
            && ShiftMatcher.Assigned.Contains(s.Status) && s.StartTime < today && s.EndTime >= since, ct);
        return DateOnly.FromDateTime(night ? today.AddDays(-1) : today);
    }
}
