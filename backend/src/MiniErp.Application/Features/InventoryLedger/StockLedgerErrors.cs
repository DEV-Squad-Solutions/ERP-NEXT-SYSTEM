using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.InventoryLedger;

public static class StockLedgerErrors
{
    public static Error StoreNotFound(int storeId) =>
        Error.NotFound(
            "StockLedger.StoreNotFound",
            $"المخزن رقم {storeId} غير موجود في هذه الشركة.");

    public static Error ItemNotFound(int itemId) =>
        Error.NotFound(
            "StockLedger.ItemNotFound",
            $"الصنف رقم {itemId} غير موجود في هذه الشركة.");
}
