using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shift.API.RateLimiting;
using Shift.Application.Features.Staff.Bulk;
using Shift.Application.Features.Staff.ChangePosition;
using Shift.Application.Features.Staff.Create;
using Shift.Application.Features.Staff.Deactivate;
using Shift.Application.Features.Staff.Detail;
using Shift.Application.Features.Staff.Lists;
using Shift.Application.Features.Staff.Erase;
using Shift.Application.Features.Staff.List;
using Shift.Application.Features.Staff.Reactivate;
using Shift.Application.Features.Staff.SetRate;
using Shift.Application.Features.Staff.UpdateAccess;
using Shift.Domain.Entities;
using Shift.Application.Features.Staff.ResendInvite;
using Shift.Application.Features.Staff.InviteCode;
using Shift.Application.Features.Staff.SetEmail;

namespace Shift.API.Controllers;

// İşletme personeli (mevcut tenant'a ekleme + listeleme). Davet/onboarding çekirdeği.
[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = Roles.Panel)]
public class StaffController : ControllerBase
{
    private readonly IMediator _mediator;

    public StaffController(IMediator mediator)
    {
        _mediator = mediator;
    }

    // Personel ekle: yeni tenant açmaz, mevcut işletmeye User+rol+şube(+pozisyon) ekler.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateStaffCommand command)
    {
        var result = await _mediator.Send(command);
        return Ok(result);
    }

    // Listeden toplu davet: hatalı satır diğerlerini durdurmaz, her satırın sonucu döner.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("bulk")]
    public async Task<IActionResult> InviteList([FromBody] InviteStaffListCommand command)
        => Ok(await _mediator.Send(command));

    // Ekip listesi (atama dropdown'ları + roster).
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var result = await _mediator.Send(new ListStaffQuery());
        return Ok(result);
    }

    // Kişi sayfası.
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id) => Ok(await _mediator.Send(new StaffDetailQuery(id)));

    // ── İşe giriş ve çıkış listesi ──

    public record StartListBody(StaffListKind Kind, DateOnly? LeavingOn = null);
    public record LeavingOnBody(DateOnly? LeavingOn);
    public record StepBody(string? Title);
    public record StepDoneBody(bool Done);
    public record TemplateBody(ListTemplateItemDto[]? Items);

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("{id:guid}/lists")]
    public async Task<IActionResult> Lists(Guid id) => Ok(await _mediator.Send(new StaffListsQuery(id)));

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id:guid}/lists")]
    public async Task<IActionResult> StartList(Guid id, [FromBody] StartListBody body)
        => Ok(new { id = await _mediator.Send(new StartStaffListCommand(id, body.Kind, body.LeavingOn)) });

    [Authorize(Roles = Roles.Managers)]
    [HttpPut("lists/{id:guid}")]
    public async Task<IActionResult> LeavingOn(Guid id, [FromBody] LeavingOnBody body)
    {
        await _mediator.Send(new SetLeavingOnCommand(id, body.LeavingOn));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("lists/{id:guid}/close")]
    public async Task<IActionResult> CloseList(Guid id)
    {
        await _mediator.Send(new CloseStaffListCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("lists/{id:guid}")]
    public async Task<IActionResult> DeleteList(Guid id)
    {
        await _mediator.Send(new DeleteStaffListCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("lists/{id:guid}/steps")]
    public async Task<IActionResult> AddStep(Guid id, [FromBody] StepBody body)
        => Ok(new { id = await _mediator.Send(new AddListStepCommand(id, body.Title ?? "")) });

    [Authorize(Roles = Roles.Managers)]
    [HttpPut("list-steps/{id:guid}")]
    public async Task<IActionResult> SetStep(Guid id, [FromBody] StepDoneBody body)
    {
        await _mediator.Send(new SetListStepCommand(id, body.Done));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("list-steps/{id:guid}")]
    public async Task<IActionResult> DeleteStep(Guid id)
    {
        await _mediator.Send(new DeleteListStepCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Owner)]
    [HttpGet("list-template")]
    public async Task<IActionResult> Template([FromQuery] StaffListKind kind) => Ok(await _mediator.Send(new ListTemplateQuery(kind)));

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("list-template")]
    public async Task<IActionResult> SaveTemplate([FromQuery] StaffListKind kind, [FromBody] TemplateBody body)
    {
        await _mediator.Send(new SaveListTemplateCommand(kind, body.Items!));
        return NoContent();
    }

    // Daveti tekrar gönder (yalnız davet-bekleyen/pasif kullanıcıya; eski linkler iptal olur).
    // E-posta tetikleyen uç → auth-strict (bombardıman önleme), yetkili istekte bile.
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id:guid}/resend-invite")]
    public async Task<IActionResult> ResendInvite(Guid id)
    {
        await _mediator.Send(new ResendInviteCommand(id));
        return Ok(new { message = "Davet e-postası yeniden gönderildi." });
    }

    // Yüz yüze davet kodu. Rate limit YOK: e-posta gitmez, ekip art arda eklenir.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("{id:guid}/invite-code")]
    public async Task<IActionResult> InviteCode(Guid id) => Ok(await _mediator.Send(new CreateInviteCodeCommand(id)));

    public record EmailBody(string? Email);

    // Hesabı açılmamış kişinin e-postası; davet de gider → resend ile aynı sınır.
    [EnableRateLimiting(AuthRateLimitPolicies.AuthStrict)]
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/email")]
    public async Task<IActionResult> SetEmail(Guid id, [FromBody] EmailBody body)
    {
        await _mediator.Send(new SetStaffEmailCommand(id, body.Email ?? ""));
        return NoContent();
    }

    // İşten ayrılan personeli pasifleştir (silme değil — geçmiş korunur, login kapanır).
    // Rate limit YOK: e-posta/SMS tetiklemiyor (resend-invite'taki bombardıman riski burada yok).
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/deactivate")]
    public async Task<IActionResult> Deactivate(Guid id)
    {
        return Ok(await _mediator.Send(new DeactivateStaffCommand(id)));
    }

    // Pozisyon değiştir (null = pozisyonsuz).
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/position")]
    public async Task<IActionResult> ChangePosition(Guid id, [FromBody] ChangePositionBody body)
    {
        await _mediator.Send(new ChangeStaffPositionCommand(id, body.PositionId, User.IsInRole("Owner")));
        return NoContent();
    }

    // Pasifleştirilen personeli yeniden aç.
    [Authorize(Roles = Roles.Managers)]
    [HttpPatch("{id:guid}/reactivate")]
    public async Task<IActionResult> Reactivate(Guid id)
    {
        await _mediator.Send(new ReactivateStaffCommand(id));
        return Ok(new { message = "Personel yeniden aktifleştirildi." });
    }

    // Ayrılan kişinin bilgilerini kalıcı sil (saat ve bordro satırları adsız durur). YALNIZ sahip.
    [Authorize(Roles = "Owner")]
    [HttpPost("{id:guid}/erase")]
    public async Task<IActionResult> Erase(Guid id)
    {
        await _mediator.Send(new EraseStaffCommand(id));
        return NoContent();
    }

    // Rol ve şubeler. Yetkiyi belirlediği için YALNIZ sahip.
    [Authorize(Roles = "Owner")]
    [HttpPatch("{id:guid}/access")]
    public async Task<IActionResult> UpdateAccess(Guid id, [FromBody] AccessBody body)
    {
        await _mediator.Send(new UpdateStaffAccessCommand(id, body.Role, body.BranchIds ?? [], body.AllBranches, body.PayHidden, body.CustomRoleId));
        return NoContent();
    }

    public record AccessBody(RoleType Role, Guid[]? BranchIds, bool AllBranches = false, bool PayHidden = false, Guid? CustomRoleId = null);

    // Kişiye özel saat ücreti (null = pozisyon ücreti). Para etkisi olduğu için YALNIZ sahip.
    [Authorize(Roles = "Owner")]
    [HttpPatch("{id:guid}/rate")]
    public async Task<IActionResult> SetRate(Guid id, [FromBody] SetRateBody body)
    {
        await _mediator.Send(new SetStaffRateCommand(id, body.HourlyRate));
        return NoContent();
    }

    public record SetRateBody(decimal? HourlyRate);

    public record ChangePositionBody(Guid? PositionId);
}
