using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;

namespace Shift.Application.Features.Branches.Update;

// Şubenin adı ve adresi. Yalnız işletme sahibi (AccessPolicy).
public record UpdateBranchCommand(Guid Id, string Name, string? Address) : IRequest;

public class UpdateBranchValidator : AbstractValidator<UpdateBranchCommand>
{
    public UpdateBranchValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("Şube adı zorunlu.").MaximumLength(150);
        RuleFor(x => x.Address).MaximumLength(300);
    }
}

public class UpdateBranchHandler : IRequestHandler<UpdateBranchCommand>
{
    private readonly IShiftDbContext _db;

    public UpdateBranchHandler(IShiftDbContext db) => _db = db;

    public async Task Handle(UpdateBranchCommand request, CancellationToken ct)
    {
        var branch = await _db.Branches.FirstOrDefaultAsync(b => b.Id == request.Id, ct)
            ?? throw new KeyNotFoundException("Şube bulunamadı.");
        var name = request.Name.Trim();
        if (await _db.Branches.AnyAsync(b => b.Id != branch.Id && b.Name == name, ct))
            throw new InvalidOperationException("Bu isimde bir şube zaten var.");

        branch.Name = name;
        branch.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
        branch.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }
}
