using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Authorization;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Announcements.List;

namespace Shift.Application.Features.Announcements.Get;

public class GetAnnouncementHandler : IRequestHandler<GetAnnouncementQuery, AnnouncementDto?>
{
    private readonly IShiftDbContext _db;
    private readonly ICurrentUserProvider _currentUser;

    public GetAnnouncementHandler(IShiftDbContext db, ICurrentUserProvider currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<AnnouncementDto?> Handle(GetAnnouncementQuery request, CancellationToken ct)
    {
        // Global filter → sadece bu tenant'ın duyurusu (IDOR koruması).
        var me = await AccessScope.LoadAsync(_db, _currentUser, ct);
        return await _db.Announcements.Where(a => a.Id == request.Id).ToDtos(me).FirstOrDefaultAsync(ct);
    }
}
