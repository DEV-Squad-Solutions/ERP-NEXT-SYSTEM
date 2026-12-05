using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.InventoryLedger;
using MiniErp.Domain.Enums;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Inventory;

/// <summary>
/// دفتر حركة المخزون: قراءة فقط فوق ItemMovements.
///
/// الحركة نفسها بتحمل QuantityAfter (رصيد الصنف في المخزن بعدها)، فالرصيد
/// الجاري هنا مش محسوب بالجمع على الصفحة الحالية — بتيجي مع السطر. يعني
/// السطر في الصفحة التانية بيوري رصيده الحقيقي مش رصيد الصفحة.
/// </summary>
public sealed class StockLedgerService(
    ApplicationDbContext dbContext,
    ICurrentCompanyContext currentCompanyContext)
    : IStockLedgerService
{
    private readonly int companyId = currentCompanyContext.CompanyId;

    // الحركات اللي مصدرها فاتورة: ReferenceId بيشاور على الفاتورة،
    // فمنها بنجيب اسم الطرف.
    private static readonly ItemMovementType[] InvoiceMovementTypes =
    [
        ItemMovementType.Sales,
        ItemMovementType.SalesReturn,
        ItemMovementType.Purchase,
        ItemMovementType.PurchaseReturn
    ];

    public async Task<Result<PagedResponse<StockLedgerRowResponse>>> GetAsync(
        PaginationRequest pagination,
        StockLedgerFilterRequest filters,
        CancellationToken cancellationToken = default)
    {
        if (pagination.PageNumber <= 0 ||
            pagination.PageSize <= 0 ||
            pagination.PageSize > PaginationRequest.MaxPageSize)
        {
            return Result<PagedResponse<StockLedgerRowResponse>>.Failure(
                PaginationErrors.Invalid());
        }

        if (filters.StoreId.HasValue)
        {
            var storeExists = await dbContext.Stores
                .AsNoTracking()
                .AnyAsync(
                    store => store.CompanyId == companyId &&
                        store.Id == filters.StoreId.Value,
                    cancellationToken);
            if (!storeExists)
            {
                return Result<PagedResponse<StockLedgerRowResponse>>.Failure(
                    StockLedgerErrors.StoreNotFound(filters.StoreId.Value));
            }
        }

        if (filters.ItemId.HasValue)
        {
            var itemExists = await dbContext.Items
                .AsNoTracking()
                .AnyAsync(
                    item => item.CompanyId == companyId &&
                        item.Id == filters.ItemId.Value,
                    cancellationToken);
            if (!itemExists)
            {
                return Result<PagedResponse<StockLedgerRowResponse>>.Failure(
                    StockLedgerErrors.ItemNotFound(filters.ItemId.Value));
            }
        }

        var query = dbContext.ItemMovements
            .AsNoTracking()
            .Where(movement => movement.CompanyId == companyId);

        if (filters.StoreId.HasValue)
        {
            query = query.Where(movement =>
                movement.StoreId == filters.StoreId.Value);
        }

        if (filters.ItemId.HasValue)
        {
            query = query.Where(movement =>
                movement.ItemId == filters.ItemId.Value);
        }

        if (filters.MovementType.HasValue)
        {
            query = query.Where(movement =>
                movement.MovementType == filters.MovementType.Value);
        }

        if (filters.FromDate.HasValue)
        {
            query = query.Where(movement =>
                movement.MovementDate >= filters.FromDate.Value);
        }

        if (filters.ToDate.HasValue)
        {
            query = query.Where(movement =>
                movement.MovementDate <= filters.ToDate.Value);
        }

        if (!string.IsNullOrWhiteSpace(filters.Search))
        {
            var term = filters.Search.Trim();
            query = query.Where(movement =>
                EF.Functions.Like(movement.ReferenceNumber, $"%{term}%") ||
                (movement.Description != null &&
                    EF.Functions.Like(movement.Description, $"%{term}%")));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var rows = await query
            .OrderByDescending(movement => movement.MovementDate)
            .ThenByDescending(movement => movement.Id)
            .Skip((pagination.PageNumber - 1) * pagination.PageSize)
            .Take(pagination.PageSize)
            .Select(movement => new
            {
                movement.Id,
                movement.MovementDate,
                movement.ReferenceNumber,
                movement.MovementType,
                ItemName = movement.Item.Name,
                StoreName = movement.Store.Name,
                movement.QuantityIn,
                movement.QuantityOut,
                movement.QuantityAfter,
                Price = movement.UnitCost ?? 0m,
                Total = movement.TotalCost,
                movement.Description,
                movement.ReferenceId,
                PartyName = InvoiceMovementTypes.Contains(movement.MovementType)
                    ? dbContext.Invoices
                        .Where(invoice =>
                            invoice.CompanyId == companyId &&
                            invoice.Id == movement.ReferenceId)
                        .Select(invoice => invoice.BusinessPartner.Name)
                        .FirstOrDefault()
                    : null
            })
            .ToListAsync(cancellationToken);

        var items = rows
            .Select(row => new StockLedgerRowResponse(
                row.Id,
                row.MovementDate,
                row.ReferenceNumber,
                row.MovementType,
                row.ItemName,
                row.StoreName,
                row.PartyName,
                row.QuantityIn,
                row.QuantityOut,
                row.QuantityAfter,
                row.Price,
                row.Total,
                row.Description))
            .ToList();

        var totalPages = totalCount == 0
            ? 0
            : (int)Math.Ceiling(totalCount / (double)pagination.PageSize);

        return Result<PagedResponse<StockLedgerRowResponse>>.Success(
            new PagedResponse<StockLedgerRowResponse>(
                items,
                pagination.PageNumber,
                pagination.PageSize,
                totalCount,
                totalPages));
    }
}
