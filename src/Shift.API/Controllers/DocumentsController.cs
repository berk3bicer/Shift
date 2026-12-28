using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Net.Http.Headers;
using Shift.API.RateLimiting;
using Shift.Application.Features.Documents;

namespace Shift.API.Controllers;

// Personel belge takibi ve belge dosyaları. Dosya yalnız bu uçtan akar (imzalı bağlantı yok);
// izin, şube ve kişi kuralı her istekte AccessPolicy'de.
[ApiController]
[Route("api/documents")]
[Authorize]
public class DocumentsController : ControllerBase
{
    private readonly IMediator _mediator;

    public DocumentsController(IMediator mediator) => _mediator = mediator;

    private const int MaxRequest = DocumentContent.MaxBytes + 256 * 1024;

    [Authorize(Roles = Roles.Managers)]
    [HttpGet]
    public async Task<IActionResult> Board([FromQuery] Guid branchId) => Ok(await _mediator.Send(new DocumentBoardQuery(branchId)));

    [Authorize(Roles = Roles.Owner)]
    [HttpPut("types")]
    public async Task<IActionResult> SaveType([FromBody] SaveDocumentTypeCommand command)
        => Ok(new { id = await _mediator.Send(command) });

    [Authorize(Roles = Roles.Owner)]
    [HttpDelete("types/{id:guid}")]
    public async Task<IActionResult> DeleteType(Guid id)
    {
        await _mediator.Send(new DeleteDocumentTypeCommand(id));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("mark")]
    public async Task<IActionResult> Mark([FromBody] MarkDocumentCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [Authorize(Roles = Roles.Team)]
    [HttpGet("mine")]
    public async Task<IActionResult> Mine() => Ok(await _mediator.Send(new MyDocumentsQuery()));

    [Authorize(Roles = Roles.Managers)]
    [HttpGet("people/{userId:guid}")]
    public async Task<IActionResult> Person(Guid userId) => Ok(await _mediator.Send(new PersonDocumentsQuery(userId)));

    // Tamamı bellekte tamponlanır (şifresiz hâli diske yazılmaz) ve işletme kilidinden önce okunur.
    [Authorize(Roles = Roles.Managers)]
    [HttpPost("files")]
    [FileTooLarge]
    [RequestSizeLimit(MaxRequest)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequest, MemoryBufferThreshold = MaxRequest)]
    [ServiceFilter(typeof(UploadLimitFilter))]
    public async Task<IActionResult> Upload(IFormFile file, [FromForm] Guid userId, [FromForm] Guid? typeId, [FromForm] Guid? documentId,
        [FromForm] string? title, [FromForm] DateOnly? expiresOn, [FromForm] bool newVersion, CancellationToken ct)
        => Ok(await _mediator.Send(new UploadDocumentFileCommand(
            userId, await Bytes(file, ct), file.FileName, typeId, documentId, title, expiresOn, newVersion), ct));

    [Authorize(Roles = Roles.Team)]
    [HttpPost("mine/files")]
    [FileTooLarge]
    [RequestSizeLimit(MaxRequest)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequest, MemoryBufferThreshold = MaxRequest)]
    [ServiceFilter(typeof(UploadLimitFilter))]
    public async Task<IActionResult> UploadMine(IFormFile file, [FromForm] Guid? typeId, [FromForm] Guid? documentId,
        [FromForm] DateOnly? expiresOn, CancellationToken ct)
        => Ok(await _mediator.Send(new UploadMyDocumentFileCommand(await Bytes(file, ct), file.FileName, typeId, documentId, expiresOn), ct));

    [Authorize(Roles = Roles.Team)]
    [HttpGet("files/{id:guid}")]
    public async Task<IActionResult> Download(Guid id, [FromQuery] int download, CancellationToken ct)
    {
        var file = await _mediator.Send(new DocumentFileQuery(id), ct);
        var disposition = new ContentDispositionHeaderValue(download == 1 ? "attachment" : "inline");
        disposition.SetHttpFileName(file.Name);
        Response.Headers.ContentDisposition = disposition.ToString();
        Response.Headers.CacheControl = "no-store, private";
        Response.Headers.XContentTypeOptions = "nosniff";
        // PDF'te sandbox yok: tarayıcının PDF görüntüleyicisi açılmıyor.
        Response.Headers.ContentSecurityPolicy = file.ContentType == "application/pdf"
            ? "default-src 'none'; object-src 'self'; frame-ancestors 'none'"
            : "default-src 'none'; sandbox";
        return File(file.Content, file.ContentType);
    }

    public record DecideBody(bool Accept, DateOnly? ExpiresOn = null, string? Note = null, IReadOnlyList<Guid>? FileIds = null);

    [Authorize(Roles = Roles.Managers)]
    [HttpPost("files/{id:guid}/decide")]
    public async Task<IActionResult> Decide(Guid id, [FromBody] DecideBody body)
    {
        await _mediator.Send(new DecideDocumentFileCommand(id, body.Accept, body.ExpiresOn, body.Note, body.FileIds));
        return NoContent();
    }

    // Personel yalnız kendi bekleyenini geri çekebilir.
    [Authorize(Roles = Roles.Team)]
    [HttpDelete("files/{id:guid}")]
    public async Task<IActionResult> DeleteFile(Guid id)
    {
        await _mediator.Send(new DeleteDocumentFileCommand(id));
        return NoContent();
    }

    public record ExpiryBody(DateOnly? ExpiresOn);

    [Authorize(Roles = Roles.Managers)]
    [HttpPut("{documentId:guid}/expiry")]
    public async Task<IActionResult> Expiry(Guid documentId, [FromBody] ExpiryBody body)
    {
        await _mediator.Send(new SetDocumentExpiryCommand(documentId, body.ExpiresOn));
        return NoContent();
    }

    [Authorize(Roles = Roles.Managers)]
    [HttpDelete("{documentId:guid}")]
    public async Task<IActionResult> Delete(Guid documentId)
    {
        await _mediator.Send(new DeleteDocumentCommand(documentId));
        return NoContent();
    }

    private static async Task<byte[]> Bytes(IFormFile file, CancellationToken ct)
    {
        using var memory = new MemoryStream((int)file.Length);
        await file.CopyToAsync(memory, ct);
        return memory.ToArray();
    }

    // Form okunmadan bakılır: büyük dosyada anlaşılır cümle dönsün.
    private sealed class FileTooLargeAttribute : Attribute, IResourceFilter
    {
        public void OnResourceExecuting(ResourceExecutingContext context)
        {
            if (context.HttpContext.Request.ContentLength > MaxRequest)
                context.Result = new ObjectResult(new ProblemDetails
                {
                    Status = StatusCodes.Status413PayloadTooLarge, Title = "Dosya çok büyük", Detail = DocumentContent.SizeMessage
                }) { StatusCode = StatusCodes.Status413PayloadTooLarge };
        }

        public void OnResourceExecuted(ResourceExecutedContext context) { }
    }

    [Authorize(Roles = Roles.Leads)]
    [HttpGet("schedule")]
    public async Task<IActionResult> Schedule([FromQuery] Guid branchId, [FromQuery] DateTime from, [FromQuery] DateTime to)
        => Ok(await _mediator.Send(new ScheduleDocumentsQuery(branchId, from, to)));
}
