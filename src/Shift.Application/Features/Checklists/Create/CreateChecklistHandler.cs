using MediatR;
using Shift.Application.Common.Interfaces;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Checklists.Create;

public class CreateChecklistHandler
    : IRequestHandler<CreateChecklistCommand, CreateChecklistResult>
{
    private readonly IShiftDbContext _db;

    public CreateChecklistHandler(IShiftDbContext db)
    {
        _db = db;
    }

    public async Task<CreateChecklistResult> Handle(
        CreateChecklistCommand request, CancellationToken ct)
    {
        // TenantId YOK — interceptor hem şablonu hem maddeleri (ITenantEntity) damgalar.
        var checklist = new Checklist { IsActive = true, Items = ChecklistInputs.Items(request) };
        await ChecklistInputs.ApplyAsync(_db, checklist, request, ct);
        _db.Checklists.Add(checklist);
        await _db.SaveChangesAsync(ct);
        return new CreateChecklistResult(checklist.Id);
    }
}
