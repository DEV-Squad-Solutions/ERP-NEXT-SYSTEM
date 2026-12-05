using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.InventoryLedger;

public interface IStockLedgerService : IScopedService
{
    Task<Result<PagedResponse<StockLedgerRowResponse>>> GetAsync(
        PaginationRequest pagination,
        StockLedgerFilterRequest filters,
        CancellationToken cancellationToken = default);
}
