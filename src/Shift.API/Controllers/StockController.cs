using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shift.Application.Features.Stock;

namespace Shift.API.Controllers;

// Stok ve sipariş. Kimin girebildiği ve hangi şube: AccessPolicy (Permission.Stock).
[ApiController]
[Route("api/stock")]
[Authorize(Roles = Roles.Panel)]
public class StockController : ControllerBase
{
    private readonly IMediator _mediator;

    public StockController(IMediator mediator) => _mediator = mediator;

    [HttpGet]
    public async Task<IActionResult> Board([FromQuery] Guid branchId) => Ok(await _mediator.Send(new StockBoardQuery(branchId)));

    [HttpGet("attention")]
    public async Task<IActionResult> Attention([FromQuery] Guid branchId) => Ok(await _mediator.Send(new StockAttentionQuery(branchId)));

    [HttpPut("items")]
    public async Task<IActionResult> SaveItem([FromBody] SaveStockItemCommand command) => Ok(new { id = await _mediator.Send(command) });

    [HttpPost("items/list")]
    public async Task<IActionResult> AddItems([FromBody] AddStockItemsCommand command) => Ok(new { added = await _mediator.Send(command) });

    [HttpPost("copy")]
    public async Task<IActionResult> Copy([FromBody] CopyStockCommand command) => Ok(new { added = await _mediator.Send(command) });

    [HttpDelete("items/{id:guid}")]
    public async Task<IActionResult> DeleteItem(Guid id)
    {
        await _mediator.Send(new DeleteStockItemCommand(id));
        return NoContent();
    }

    [HttpGet("items/{id:guid}/history")]
    public async Task<IActionResult> History(Guid id) => Ok(await _mediator.Send(new StockHistoryQuery(id)));

    [HttpPost("waste")]
    public async Task<IActionResult> Waste([FromBody] WasteStockCommand command)
    {
        await _mediator.Send(command);
        return NoContent();
    }

    [HttpPost("count")]
    public async Task<IActionResult> Count([FromBody] CountStockCommand command) => Ok(await _mediator.Send(command));

    [HttpPut("suppliers")]
    public async Task<IActionResult> SaveSupplier([FromBody] SaveSupplierCommand command) => Ok(new { id = await _mediator.Send(command) });

    [HttpDelete("suppliers/{id:guid}")]
    public async Task<IActionResult> DeleteSupplier(Guid id)
    {
        await _mediator.Send(new DeleteSupplierCommand(id));
        return NoContent();
    }

    [HttpGet("orders/{id:guid}")]
    public async Task<IActionResult> Order(Guid id) => Ok(await _mediator.Send(new StockOrderQuery(id)));

    [HttpPut("orders")]
    public async Task<IActionResult> SaveOrder([FromBody] SaveStockOrderCommand command) => Ok(new { id = await _mediator.Send(command) });

    [HttpPost("orders/{id:guid}/send")]
    public async Task<IActionResult> Send(Guid id)
    {
        await _mediator.Send(new SendStockOrderCommand(id));
        return NoContent();
    }

    [HttpPost("orders/receive")]
    public async Task<IActionResult> Receive([FromBody] ReceiveStockOrderCommand command) => Ok(await _mediator.Send(command));

    [HttpDelete("orders/{id:guid}")]
    public async Task<IActionResult> Cancel(Guid id)
    {
        await _mediator.Send(new CancelStockOrderCommand(id));
        return NoContent();
    }
}
