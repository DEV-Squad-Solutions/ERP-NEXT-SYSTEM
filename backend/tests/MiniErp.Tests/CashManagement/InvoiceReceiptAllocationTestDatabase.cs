using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Features.CashVouchers;
using MiniErp.Domain.Entities.CashManagement;
using MiniErp.Domain.Entities.Invoicing;
using MiniErp.Domain.Enums;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Persistence.Interceptors;
using MiniErp.Infrastructure.Services.CashVouchers;
using MiniErp.Tests.TestDoubles;
using Microsoft.AspNetCore.Http;

namespace MiniErp.Tests.CashManagement;

/// <summary>
/// A receipt and the invoices it may settle, on a real model schema (EnsureCreated),
/// so the allocation rows and the paid amounts are exercised as they are in the app.
/// </summary>
internal sealed class InvoiceReceiptAllocationTestDatabase : IAsyncDisposable
{
    private readonly SqliteConnection connection;

    private InvoiceReceiptAllocationTestDatabase(
        SqliteConnection connection,
        ApplicationDbContext context)
    {
        this.connection = connection;
        Context = context;
    }

    public ApplicationDbContext Context { get; }

    public InvoiceReceiptAllocationService Service =>
        new(Context, new AllocationCompanyContext(1));

    public static async Task<InvoiceReceiptAllocationTestDatabase> CreateAsync()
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
        await SeedAsync(context);
        context.ChangeTracker.Clear();
        return new InvoiceReceiptAllocationTestDatabase(connection, context);
    }

    private static async Task SeedAsync(ApplicationDbContext context)
    {
        await context.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO Companies (
                Id, Name, Address, CommercialRegister, TaxNumber, ManagerName,
                RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted)
            VALUES (1, 'Allocation Test Company', 'Address', 'CR', 'TAX',
                'Manager', randomblob(8), 'test', '2026-01-01', 'test', 0);

            INSERT INTO CompanySettings (CompanyId, BaseCurrency, StockBalanceCheckMode)
            VALUES (1, 1, 1);

            INSERT INTO FiscalYears (
                Id, CompanyId, Name, StartDate, EndDate, Status, IsCurrent,
                RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted)
            VALUES (1, 1, '2026', '2026-01-01', '2026-12-31', 1, 1,
                randomblob(8), 'test', '2026-01-01', 'test', 0);

            """);

        // Partners through the model, so every non-null column gets its own default.
        context.BusinessPartners.AddRange(
            new MiniErp.Domain.Entities.BusinessPartners.BusinessPartner
            {
                CompanyId = 1,
                Code = "BP-1",
                Name = "Customer One",
                Currency = CurrencyCode.EGP,
                CreditLimit = 0m
            },
            new MiniErp.Domain.Entities.BusinessPartners.BusinessPartner
            {
                CompanyId = 1,
                Code = "BP-2",
                Name = "Customer Two",
                Currency = CurrencyCode.EGP,
                CreditLimit = 0m
            });
        context.Stores.Add(new MiniErp.Domain.Entities.Inventory.Store
        {
            CompanyId = 1,
            Code = "ST-1",
            Name = "Main Store"
        });
        await context.SaveChangesAsync();
    }

    /// <summary>An invoice for the given partner with a fixed total and nothing paid.</summary>
    public async Task<Invoice> AddInvoiceAsync(
        string number,
        decimal total,
        int partnerId = 1,
        CurrencyCode currency = CurrencyCode.EGP)
    {
        var invoice = new Invoice
        {
            CompanyId = 1,
            FiscalYearId = 1,
            InvoiceNumber = number,
            InvoiceType = InvoiceType.Sales,
            InvoiceDate = new DateOnly(2026, 12, 1),
            BusinessPartnerId = partnerId,
            StoreId = 1,
            Currency = currency
        };
        Context.Invoices.Add(invoice);
        await Context.SaveChangesAsync();
        await Context.Database.ExecuteSqlRawAsync(
            $"UPDATE Invoices SET Total = {total}, BaseTotal = {total} WHERE Id = {invoice.Id}");
        Context.ChangeTracker.Clear();
        return await Context.Invoices.AsNoTracking()
            .SingleAsync(candidate => candidate.Id == invoice.Id);
    }

    /// <summary>A posted receipt for the given partner, with no allocation yet.</summary>
    public async Task<CashVoucher> AddPostedReceiptAsync(
        string number,
        decimal amount,
        int partnerId = 1,
        CurrencyCode currency = CurrencyCode.EGP)
    {
        var voucher = new CashVoucher
        {
            CompanyId = 1,
            FiscalYearId = 1,
            VoucherNumber = number,
            VoucherDate = new DateOnly(2026, 12, 1),
            Direction = CashDirection.Receipt,
            PartyType = CashPartyType.Partner,
            BusinessPartnerId = partnerId,
            Amount = amount,
            Currency = currency,
            IsPosted = true
        };
        voucher.ApplyExchangeRate(null, 1m);
        Context.CashVouchers.Add(voucher);
        await Context.SaveChangesAsync();
        Context.ChangeTracker.Clear();
        return await Context.CashVouchers.AsNoTracking()
            .SingleAsync(candidate => candidate.Id == voucher.Id);
    }

    public Task<Invoice> ReloadInvoiceAsync(int invoiceId)
    {
        Context.ChangeTracker.Clear();
        return Context.Invoices.AsNoTracking()
            .SingleAsync(invoice => invoice.Id == invoiceId);
    }

    public Task<int> CountJournalEntriesAsync() =>
        Context.JournalEntries.CountAsync();

    public Task<int> CountPartnerMovementsAsync() =>
        Context.BusinessPartnerMovements.CountAsync();

    public ValueTask DisposeAsync() => new(DisposeCoreAsync());

    private async Task DisposeCoreAsync()
    {
        await Context.DisposeAsync();
        await connection.DisposeAsync();
    }
}

internal sealed record AllocationCompanyContext(int CompanyId)
    : ICurrentCompanyContext;
