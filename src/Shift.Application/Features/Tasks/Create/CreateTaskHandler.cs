using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Tasks.Create;

public class CreateTaskHandler : IRequestHandler<CreateTaskCommand, CreateTaskResult>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public CreateTaskHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<CreateTaskResult> Handle(CreateTaskCommand request, CancellationToken ct)
    {
        // ── FK güvenliği: gönderilen ID'ler bu tenant'a ait mi? (global filter altında) ──
        var branchExists = await _db.Branches.AnyAsync(b => b.Id == request.BranchId, ct);
        if (!branchExists)
            throw new InvalidOperationException("Şube bulunamadı.");

        if (request.AssignedUserId is { } userId)
        {
            var userExists = await _db.Users.AnyAsync(u => u.Id == userId, ct);
            if (!userExists)
                throw new InvalidOperationException("Atanacak personel bulunamadı.");
        }

        if (request.AssignedPositionId is { } positionId)
        {
            var positionExists = await _db.Positions.AnyAsync(p => p.Id == positionId, ct);
            if (!positionExists)
                throw new InvalidOperationException("Atanacak pozisyon bulunamadı.");
        }

        var note = request.NoteId is { } noteId
            ? await _db.ShiftNotes.FirstOrDefaultAsync(n => n.Id == noteId && n.BranchId == request.BranchId, ct)
                ?? throw new InvalidOperationException("Not bulunamadı.")
            : null;
        if (note?.TaskId is not null)
            throw new InvalidOperationException("Bu nottan zaten görev açılmış.");

        var task = new TaskItem
        {
            // TenantId YOK — SaveChanges interceptor otomatik damgalar.
            BranchId = request.BranchId,
            Title = request.Title,
            Description = request.Description,
            DueDate = request.DueDate,
            Priority = request.Priority,
            Category = request.Category,
            RequiresPhoto = request.RequiresPhoto && !Common.Authorization.PilotMode.Enabled,   // pilotta fotoğraf yüklenemez
            AssignedUserId = request.AssignedUserId,
            AssignedPositionId = request.AssignedPositionId,
            Status = TaskItemStatus.ToDo,           // görev her zaman Yapılacak'ta doğar

            // "Kim oluşturdu/atadı" token'dan — client'tan değil (IDOR koruması).
            // Tamamlanma bildirimi ileride buna gidecek (MoveTaskHandler).
            CreatedByUserId = _currentUser.GetUserId()
        };

        await TaskAssignment.AddAsync(_db, task, ct);
        if (note is not null) note.Task = task;

        await _db.SaveChangesAsync(ct);

        return new CreateTaskResult(task.Id);
    }
}
