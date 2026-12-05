using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.InventoryLedger;
using MiniErp.Domain.Enums;

namespace MiniErp.Tests.Inventory;

public sealed class StockLedgerServiceTests
{
    private static PaginationRequest Page(int number, int size = 20) =>
        new() { PageNumber = number, PageSize = size };

    [Fact]
    public async Task RunningBalance_ComesFromTheMovement_NotFromThePage()
    {
        await using var database = await StockLedgerTestDatabase.CreateAsync();
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 1), 10m, 0m, 10m, referenceId: 1);
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 2), 0m, 4m, 6m,
            ItemMovementType.Sales, referenceId: 2);
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 3), 0m, 1m, 5m,
            ItemMovementType.Sales, referenceId: 3);

        var first = await database.Service.GetAsync(
            Page(1, 2),
            new StockLedgerFilterRequest());
        var second = await database.Service.GetAsync(
            Page(2, 2),
            new StockLedgerFilterRequest());

        Assert.True(first.IsSuccess);
        Assert.True(second.IsSuccess);
        Assert.Equal(3, first.Value.TotalCount);
        Assert.Equal(2, first.Value.Items.Count);
        Assert.Single(second.Value.Items);

        // Newest first: 3 Jan (5), 2 Jan (6), then page two: 1 Jan (10).
        Assert.Equal(5m, first.Value.Items[0].Balance);
        Assert.Equal(6m, first.Value.Items[1].Balance);
        Assert.Equal(10m, second.Value.Items[0].Balance);

        // The page-two row keeps its real balance, not a page-local sum.
        Assert.NotEqual(first.Value.Items[0].Balance, second.Value.Items[0].Balance);
    }

    [Fact]
    public async Task StoreWithNoMovements_ReturnsAnEmptyPage()
    {
        await using var database = await StockLedgerTestDatabase.CreateAsync();
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 1), 10m, 0m, 10m, referenceId: 1);

        var result = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(StoreId: 2));

        Assert.True(result.IsSuccess);
        Assert.Equal(0, result.Value.TotalCount);
        Assert.Empty(result.Value.Items);
        Assert.Equal(0, result.Value.TotalPages);
    }

    [Fact]
    public async Task ReturnThatEmptiesTheStore_ThenRestock()
    {
        await using var database = await StockLedgerTestDatabase.CreateAsync();
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 1), 10m, 0m, 10m, referenceId: 1);
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 2),
            0m,
            10m,
            0m,
            ItemMovementType.SalesReturn,
            referenceId: 2);
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 3),
            5m,
            0m,
            5m,
            referenceId: 3);

        var result = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(ItemId: 1));

        Assert.True(result.IsSuccess);
        var balances = result.Value.Items
            .OrderBy(row => row.Date)
            .Select(row => row.Balance)
            .ToArray();

        // A negative balance is impossible by schema (CK_ItemMovements_NonPositiveState),
        // so the closest real case is a return that takes the store to zero.
        Assert.Equal(new[] { 10m, 0m, 5m }, balances);
    }

    [Fact]
    public async Task FiltersNarrowByStoreItemTypeAndDate()
    {
        await using var database = await StockLedgerTestDatabase.CreateAsync();
        await database.AddMovementAsync(
            new DateOnly(2026, 1, 1), 10m, 0m, 10m, referenceId: 1);
        await database.AddMovementAsync(
            new DateOnly(2026, 2, 1),
            0m,
            3m,
            7m,
            ItemMovementType.Sales,
            reference: "INV-77",
            referenceId: 2);

        var byType = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(MovementType: ItemMovementType.Sales));
        var byDate = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(
                FromDate: new DateOnly(2026, 1, 15),
                ToDate: new DateOnly(2026, 2, 15)));
        var bySearch = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(Search: "INV-77"));

        Assert.Single(byType.Value.Items);
        Assert.Equal(ItemMovementType.Sales, byType.Value.Items[0].MovementType);
        Assert.Single(byDate.Value.Items);
        Assert.Single(bySearch.Value.Items);
        Assert.Equal("INV-77", bySearch.Value.Items[0].ReferenceNumber);
    }

    [Fact]
    public async Task UnknownStoreOrItem_IsRefused()
    {
        await using var database = await StockLedgerTestDatabase.CreateAsync();

        var badStore = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(StoreId: 99));
        var badItem = await database.Service.GetAsync(
            Page(1),
            new StockLedgerFilterRequest(ItemId: 99));

        Assert.True(badStore.IsFailure);
        Assert.True(badItem.IsFailure);
    }

    [Fact]
    public async Task PageSizeAboveTheLimit_IsRefused()
    {
        await using var database = await StockLedgerTestDatabase.CreateAsync();

        var result = await database.Service.GetAsync(
            Page(1, PaginationRequest.MaxPageSize + 1),
            new StockLedgerFilterRequest());

        Assert.True(result.IsFailure);
    }
}
