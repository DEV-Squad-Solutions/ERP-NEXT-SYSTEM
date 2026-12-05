using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Api.Extensions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.InventoryLedger;

namespace MiniErp.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v{version:apiVersion}/inventory")]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
public sealed class InventoryController(IStockLedgerService stockLedgerService)
    : ApiControllerBase
{
    /// <summary>
    /// دفتر حركة المخزون: صفحة من الحركات مع رصيد كل صنف بعد كل حركة.
    /// </summary>
    [HttpGet("ledger")]
    [ProducesResponseType<PagedResponse<StockLedgerRowResponse>>(
        StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLedger(
        [FromQuery] PaginationRequest pagination,
        [FromQuery] StockLedgerFilterRequest filters,
        CancellationToken cancellationToken)
    {
        var result = await stockLedgerService.GetAsync(
            pagination,
            filters,
            cancellationToken);
        return this.ToActionResult(result);
    }
}
