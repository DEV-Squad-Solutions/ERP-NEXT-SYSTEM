using MiniErp.Domain.Enums;

namespace MiniErp.Application.Features.InventoryLedger;

/// <summary>
/// سطر واحد في دفتر حركة المخزون.
///
/// الرصيد (Balance) هو رصيد الصنف في المخزن بعد هذه الحركة، مخزّن على الحركة
/// نفسها، فالسطر بيحمل نفس الرقم مهما كانت الصفحة أو ترتيب العرض.
/// </summary>
public sealed record StockLedgerRowResponse(
    int Id,
    DateOnly Date,
    string ReferenceNumber,
    ItemMovementType MovementType,
    string ItemName,
    string? StoreName,
    string? PartyName,
    decimal QuantityIn,
    decimal QuantityOut,
    decimal Balance,
    decimal Price,
    decimal Total,
    string? Description);
