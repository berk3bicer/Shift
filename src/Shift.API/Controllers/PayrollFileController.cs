using System.Text.Json;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Shift.Application.Common.Services.Sheets;
using Shift.Application.Features.PayrollFiles;

namespace Shift.API.Controllers;

// Bordro programı dosyası. Yetki (ücret izni) AccessPolicy'de.
[ApiController]
[Route("api/payroll-file")]
[Authorize]
public class PayrollFileController : ControllerBase
{
    // Dosya + eşleştirme. Tamamı bellekte tamponlanır: yüklenen dosya diske yazılmaz.
    private const int MaxRequest = SheetDocument.MaxBytes + 256 * 1024;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly IMediator _mediator;

    public PayrollFileController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] DateOnly month, [FromQuery] Guid? branchId, CancellationToken ct)
        => Ok(await _mediator.Send(new PayrollFileQuery(month, branchId), ct));

    [HttpPut("people")]
    public async Task<IActionResult> People([FromBody] SetPayrollPeopleCommand command, CancellationToken ct)
    {
        await _mediator.Send(command, ct);
        return NoContent();
    }

    [HttpPost("read")]
    [FileTooLarge]
    [RequestSizeLimit(MaxRequest)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequest, MemoryBufferThreshold = MaxRequest)]
    public async Task<IActionResult> Read(
        IFormFile file, [FromForm] string? sheet, [FromForm] int? headerRow, [FromForm] int? firstRow, CancellationToken ct)
        => Ok(await _mediator.Send(new ReadPayrollFileQuery(await Bytes(file, ct), file.FileName, sheet, headerRow, firstRow), ct));

    [HttpPost("preview")]
    [FileTooLarge]
    [RequestSizeLimit(MaxRequest)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequest, MemoryBufferThreshold = MaxRequest)]
    public async Task<IActionResult> Preview(IFormFile file, [FromForm] string options, CancellationToken ct)
        => Ok(await _mediator.Send(new PreviewPayrollFileQuery(await Bytes(file, ct), file.FileName, Parse(options)), ct));

    [HttpPost("fill")]
    [FileTooLarge]
    [RequestSizeLimit(MaxRequest)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequest, MemoryBufferThreshold = MaxRequest)]
    public async Task<IActionResult> Fill(IFormFile file, [FromForm] string options, CancellationToken ct)
        => Download(await _mediator.Send(new FillPayrollFileCommand(await Bytes(file, ct), file.FileName, Parse(options)), ct));

    // Form okunmadan bakılır: büyük dosyada anlaşılır cümle dönsün.
    private sealed class FileTooLargeAttribute : Attribute, IResourceFilter
    {
        public void OnResourceExecuting(ResourceExecutingContext context)
        {
            if (context.HttpContext.Request.ContentLength > MaxRequest)
                context.Result = new ObjectResult(new ProblemDetails
                {
                    Status = StatusCodes.Status413PayloadTooLarge, Title = "Dosya çok büyük", Detail = "Dosya en çok 2 MB olabilir."
                }) { StatusCode = StatusCodes.Status413PayloadTooLarge };
        }

        public void OnResourceExecuted(ResourceExecutedContext context) { }
    }

    public record ZirveBody(DateOnly Month, Guid? BranchId = null, IReadOnlyList<Guid>? Exclude = null);

    [HttpPost("zirve/preview")]
    public async Task<IActionResult> ZirvePreview([FromBody] ZirveBody body, CancellationToken ct)
        => Ok(await _mediator.Send(new PreviewZirveQuery(body.Month, body.BranchId, body.Exclude), ct));

    [HttpGet("zirve")]
    public async Task<IActionResult> Zirve(
        [FromQuery] DateOnly month, [FromQuery] Guid? branchId, [FromQuery] Guid[] exclude, CancellationToken ct)
        => Download(await _mediator.Send(new ZirveFileQuery(month, branchId, exclude), ct));

    [HttpDelete("mappings/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await _mediator.Send(new DeletePayrollLayoutCommand(id), ct);
        return NoContent();
    }

    private static async Task<byte[]> Bytes(IFormFile file, CancellationToken ct)
    {
        using var memory = new MemoryStream((int)file.Length);
        await file.CopyToAsync(memory, ct);
        return memory.ToArray();
    }

    private static PayrollFillRequest Parse(string options)
    {
        try { return JsonSerializer.Deserialize<PayrollFillRequest>(options, Json) ?? throw new JsonException(); }
        catch (JsonException) { throw new InvalidOperationException("Eşleştirme bilgisi okunamadı."); }
    }

    private FileContentResult Download(PayrollDownload file)
        => File(file.Content, file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase)
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/octet-stream", file.FileName);
}
