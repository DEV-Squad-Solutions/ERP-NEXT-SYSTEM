using MiniErp.Domain.Enums;

namespace MiniErp.Application.Features.InventoryLedger;

/// <summary>فلاتر دفتر حركة المخزون.</summary>
public sealed record StockLedgerFilterRequest(
    int? StoreId = null,
    int? ItemId = null,
    ItemMovementType? MovementType = null,
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    string? Search = null);
