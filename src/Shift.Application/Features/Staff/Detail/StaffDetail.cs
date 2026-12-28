using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Staff.List;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Staff.Detail;

// Kişi sayfası: listedeki satır + işe giriş / ayrılış günü ve telefon (yalnız kişiyi yönetebilene ve kendisine).
public record StaffDetailQuery(Guid UserId) : IRequest<StaffDetailDto>;

public record StaffDetailDto : StaffDto
{
    public StaffDetailDto(StaffDto row) : base(row) { }

    public DateOnly? EmploymentStartDate { get; init; }
    public DateOnly? EmploymentEndDate { get; init; }
    public string? PhoneNumber { get; init; }
}

public class StaffDetailHandler(IShiftDbContext db, ICurrentUserProvider currentUser) : IRequestHandler<StaffDetailQuery, StaffDetailDto>
{
    public async Task<StaffDetailDto> Handle(StaffDetailQuery request, CancellationToken ct)
    {
        var me = await AccessScope.LoadAsync(db, currentUser, ct);
        var row = (await new ListStaffHandler(db, currentUser).RowsAsync(me, request.UserId, ct)).FirstOrDefault()
            ?? throw new KeyNotFoundException("Kullanıcı bulunamadı.");
        if (!me.IsOwner && row.Id != me.UserId && !(me.Can(Permission.Team) && row.CanDecide)) return new StaffDetailDto(row);
        var more = await db.Users.Where(u => u.Id == row.Id)
            .Select(u => new { u.EmploymentStartDate, u.EmploymentEndDate, u.PhoneNumber }).FirstAsync(ct);
        return new StaffDetailDto(row)
        {
            EmploymentStartDate = more.EmploymentStartDate, EmploymentEndDate = more.EmploymentEndDate, PhoneNumber = more.PhoneNumber
        };
    }
}
