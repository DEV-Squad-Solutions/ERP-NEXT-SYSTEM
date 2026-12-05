using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.InventoryLedger;
using MiniErp.Domain.Entities.Catalog;
using MiniErp.Domain.Entities.Inventory;
using MiniErp.Domain.Enums;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Persistence.Interceptors;
using MiniErp.Infrastructure.Services.Inventory;
using Microsoft.AspNetCore.Http;

namespace MiniErp.Tests.Inventory;

/// <summary>
/// دفتر المخزون على مخطط حقيقي (EnsureCreated): الحركات بتتحفظ برصيدها بعدها،
/// والقراءة بترجع نفس الرصيد مهما كانت الصفحة.
/// </summary>
internal sealed class StockLedgerTestDatabase : IAsyncDisposable
{
    private readonly SqliteConnection connection;

    private StockLedgerTestDatabase(
        SqliteConnection connection,
        ApplicationDbContext context)
    {
        this.connection = connection;
        Context = context;
    }

    public ApplicationDbContext Context { get; }

    public StockLedgerService Service =>
        new(Context, new LedgerCompanyContext(1));

    public static async Task<StockLedgerTestDatabase> CreateAsync()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var interceptor = new AuditableEntityInterceptor(
            new HttpContextAccessor(),
            TimeProvider.System);
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite(connection)
            .AddInterceptors(interceptor)
            .Options;
        var context = new ApplicationDbContext(options);
        await context.Database.EnsureCreatedAsync();

        await context.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO Companies (
                Id, Name, Address, CommercialRegister, TaxNumber, ManagerName,
                RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted)
            VALUES (1, 'Ledger Test Company', 'Address', 'CR', 'TAX',
                'Manager', randomblob(8), 'test', '2026-01-01', 'test', 0);

            INSERT INTO CompanySettings (CompanyId, BaseCurrency, StockBalanceCheckMode)
            VALUES (1, 1, 1);

            INSERT INTO FiscalYears (
                Id, CompanyId, Name, StartDate, EndDate, Status, IsCurrent,
                RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted)
            VALUES (1, 1, '2026', '2026-01-01', '2026-12-31', 1, 1,
                randomblob(8), 'test', '2026-01-01', 'test', 0);
            """);

        context.Stores.AddRange(
            new Store { CompanyId = 1, Code = "ST-1", Name = "Main Store" },
            new Store { CompanyId = 1, Code = "ST-2", Name = "Empty Store" });

        var unit = new ItemUnit { CompanyId = 1, Name = "Kilogram" };
        context.ItemUnits.Add(unit);
        await context.SaveChangesAsync();

        context.Items.Add(new Item
        {
            CompanyId = 1,
            ItemUnitId = unit.Id,
            Code = "IT-1",
            Name = "Sugar"
        });

        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();
        return new StockLedgerTestDatabase(connection, context);
    }

    /// <summary>
    /// حركة مخزون برصيدها بعدها. الرصيد بيتحفظ على الحركة زي ما التطبيق بيعمل،
    /// فمفيش جمع على الصفحة وقت القراءة.
    /// </summary>
    public async Task AddMovementAsync(
        DateOnly date,
        decimal quantityIn,
        decimal quantityOut,
        decimal quantityAfter,
        ItemMovementType movementType = ItemMovementType.Purchase,
        string reference = "INV-1",
        int storeId = 1,
        int itemId = 1,
        int referenceId = 0)
    {
        var movement = new ItemMovement
        {
            CompanyId = 1,
            FiscalYearId = 1,
            StoreId = storeId,
            ItemId = itemId,
            MovementType = movementType,
            ReferenceId = referenceId,
            ReferenceNumber = reference,
            MovementDate = date,
            QuantityIn = quantityIn,
            QuantityOut = quantityOut
        };
        // The schema forbids a negative balance: CK_ItemMovements_NonPositiveState
        // requires QuantityAfter > 0, or exactly zero cost and value when the
        // balance is zero. So a fixture at zero carries a zero snapshot.
        var atZero = quantityAfter == 0m;
        movement.ApplyCostSnapshot(
            InventoryCostStatus.Final,
            pendingCostQuantity: 0m,
            unitCost: atZero ? 0m : 10m,
            totalCost: (quantityIn + quantityOut) * 10m,
            quantityAfter: quantityAfter,
            averageCostAfter: atZero ? 0m : 10m,
            inventoryValueAfter: atZero ? 0m : quantityAfter * 10m);
        Context.ItemMovements.Add(movement);
        await Context.SaveChangesAsync();
        Context.ChangeTracker.Clear();
    }

    public ValueTask DisposeAsync() => new(DisposeCoreAsync());

    private async Task DisposeCoreAsync()
    {
        await Context.DisposeAsync();
        await connection.DisposeAsync();
    }
}

internal sealed record LedgerCompanyContext(int CompanyId)
    : ICurrentCompanyContext;
