using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using MiniErp.Api.Controllers;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.AccountMappings;
using MiniErp.Application.Features.EmployeeAttendance;
using MiniErp.Application.Features.Invoices;
using MiniErp.Application.Features.PartnerItemReports;
using MiniErp.Application.Features.PayrollReport;
using MiniErp.Domain.Entities.Catalog;
using MiniErp.Domain.Entities.Inventory;
using MiniErp.Domain.Entities.Invoicing;
using MiniErp.Domain.Enums;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Persistence.Interceptors;
using MiniErp.Infrastructure.Services.AccountMappings;
using MiniErp.Infrastructure.Services.Invoices;
using MiniErp.Infrastructure.Services.PartnerItemReports;

namespace MiniErp.Tests.Qa;

/// <summary>
/// Regression tests for the five defects found in the live API sweep
/// (docs/qa/api-sweep.md, D1-D5).
/// </summary>
public sealed class ApiSweepDefectTests
{
    // D1: accountmappings answered 500 when fiscalYearId was missing, while its
    // siblings answer 400 with a validation message.
    [Fact]
    public async Task AccountMappings_WithMissingFiscalYearId_ReturnsValidation()
    {
        await using var database = await QaTestDatabase.CreateAsync();
        var service = new AccountMappingService(
            database.Context,
            new TestCurrentCompanyContext(1));

        var result = await service.GetAsync(0);

        Assert.True(result.IsFailure);
        var error = Assert.Single(result.Errors);
        Assert.Equal("AccountMappings.InvalidFiscalYearId", error.Code);
        Assert.Equal(ErrorType.Validation, error.Type);
        Assert.Equal("FiscalYearId", error.FieldName);
    }

    // D3: businesspartners/item-report dumped every movement and did not require
    // a partner. Now the partner is required and movements are paged.
    [Fact]
    public async Task PartnerItemReport_WithoutBusinessPartner_ReturnsValidation()
    {
        await using var database = await QaTestDatabase.CreateAsync();
        var service = database.CreatePartnerItemReportService();

        var result = await service.GetAsync(
            new PartnerItemReportFilterRequest(
                BusinessPartnerId: null,
                ItemId: null));

        Assert.True(result.IsFailure);
        var error = Assert.Single(result.Errors);
        Assert.Equal("PartnerItemReports.BusinessPartnerRequired", error.Code);
        Assert.Equal(ErrorType.Validation, error.Type);
    }

    [Fact]
    public async Task PartnerItemReport_PagesMovementsAndReportsTotal()
    {
        await using var database = await QaTestDatabase.CreateAsync();
        await database.SeedPartnerInvoicesAsync(lineCount: 3);
        var service = database.CreatePartnerItemReportService();

        var firstPage = await service.GetAsync(
            new PartnerItemReportFilterRequest(
                BusinessPartnerId: 1,
                ItemId: null,
                PageNumber: 1,
                PageSize: 2));
        var secondPage = await service.GetAsync(
            new PartnerItemReportFilterRequest(
                BusinessPartnerId: 1,
                ItemId: null,
                PageNumber: 2,
                PageSize: 2));

        Assert.True(firstPage.IsSuccess, firstPage.Error?.Description);
        Assert.Equal(3, firstPage.Value.MovementsTotal);
        Assert.Equal(2, firstPage.Value.Movements.Count);
        Assert.Equal(1, firstPage.Value.PageNumber);
        Assert.Equal(2, firstPage.Value.PageSize);

        Assert.True(secondPage.IsSuccess, secondPage.Error?.Description);
        Assert.Equal(3, secondPage.Value.MovementsTotal);
        Assert.Single(secondPage.Value.Movements);
        Assert.Equal(2, secondPage.Value.PageNumber);
    }

    [Fact]
    public async Task PartnerItemReport_ClampsPageSizeToTheApiCap()
    {
        await using var database = await QaTestDatabase.CreateAsync();
        var service = database.CreatePartnerItemReportService();

        var result = await service.GetAsync(
            new PartnerItemReportFilterRequest(
                BusinessPartnerId: 1,
                ItemId: null,
                PageNumber: 0,
                PageSize: 5000));

        Assert.True(result.IsSuccess, result.Error?.Description);
        Assert.Equal(1, result.Value.PageNumber);
        Assert.Equal(PartnerItemReportPaging.MaxPageSize, result.Value.PageSize);
    }

    // D4: item-balance answered 409 for a container store; the rest of the API
    // answers 400 for a bad request parameter.
    [Fact]
    public async Task ItemBalance_ForContainerStore_ReturnsValidation()
    {
        await using var database = await QaTestDatabase.CreateAsync();
        var service = new InvoiceInventoryService(
            database.Context,
            new TestCurrentCompanyContext(1),
            new UnusedInventoryStockService(),
            new UnusedInventoryCostingService());

        var result = await service.GetItemBalanceAsync(
            storeId: 2,
            itemId: 1,
            asOfDate: new DateOnly(2026, 1, 1));

        Assert.True(result.IsFailure);
        var error = Assert.Single(result.Errors);
        Assert.Equal("Invoices.ItemBalanceContainerStoreNotAllowed", error.Code);
        Assert.Equal(ErrorType.Validation, error.Type);
        Assert.Equal("StoreId", error.FieldName);
    }

    // D5: the reports accepted only startDate/endDate while the standard name
    // across the API is fromDate/toDate. Both pairs now fill the same range.
    [Fact]
    public async Task AttendanceReport_AcceptsFromDateAndToDate()
    {
        var service = new CapturingAttendanceService();
        var controller = new EmployeeAttendancesController(service)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext()
            }
        };

        await controller.GetReport(
            new EmployeeAttendanceReportRequest(default, default),
            fromDate: new DateOnly(2026, 1, 1),
            toDate: new DateOnly(2026, 1, 31));

        Assert.NotNull(service.Captured);
        Assert.Equal(new DateOnly(2026, 1, 1), service.Captured!.StartDate);
        Assert.Equal(new DateOnly(2026, 1, 31), service.Captured.EndDate);
    }

    [Fact]
    public async Task AttendanceReport_KeepsStartDateAndEndDateWorking()
    {
        var service = new CapturingAttendanceService();
        var controller = new EmployeeAttendancesController(service)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext()
            }
        };

        await controller.GetReport(
            new EmployeeAttendanceReportRequest(
                new DateOnly(2026, 2, 1),
                new DateOnly(2026, 2, 28)),
            fromDate: new DateOnly(2026, 1, 1),
            toDate: new DateOnly(2026, 1, 31));

        Assert.NotNull(service.Captured);
        Assert.Equal(new DateOnly(2026, 2, 1), service.Captured!.StartDate);
        Assert.Equal(new DateOnly(2026, 2, 28), service.Captured.EndDate);
    }

    [Fact]
    public async Task PayrollReport_AcceptsFromDateAndToDate()
    {
        var reportService = new CapturingPayrollReportService();
        var controller = new PayrollEntriesController(
            null!,
            reportService)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext()
            }
        };

        await controller.GetReport(
            new PayrollPeriodReportByDateRangeRequest(
                default,
                default,
                FromDate: new DateOnly(2026, 3, 1),
                ToDate: new DateOnly(2026, 3, 31)));

        Assert.NotNull(reportService.Captured);
        Assert.Equal(new DateOnly(2026, 3, 1), reportService.Captured!.Value.Start);
        Assert.Equal(new DateOnly(2026, 3, 31), reportService.Captured.Value.End);
    }

    private sealed record TestCurrentCompanyContext(int CompanyId)
        : ICurrentCompanyContext;

    private sealed class UnusedInventoryStockService : IInventoryStockService
    {
        public Task<IReadOnlyDictionary<int, decimal>> GetBalancesAsync(
            int storeId,
            IReadOnlyCollection<int> itemIds,
            DateOnly asOfDate,
            InventoryMovementReference? excludedMovement = null,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Error?> ValidateTimelineAsync(
            InventoryStockProposal proposal,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<bool> HasStockChangesSinceAsync(
            int storeId,
            IReadOnlyCollection<int> itemIds,
            DateTime snapshotTakenAt,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class UnusedInventoryCostingService : IInventoryCostingService
    {
        public Task LockAsync(
            IReadOnlyCollection<InventoryCostingKey> keys,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Error?> RecalculateAsync(
            IReadOnlyCollection<InventoryCostingKey> keys,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<IReadOnlyDictionary<int, InventoryCostSnapshot>>
            GetSnapshotsAsync(
                int storeId,
                IReadOnlyCollection<int> itemIds,
                DateOnly asOfDate,
                CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class CapturingAttendanceService
        : IEmployeeAttendanceService
    {
        public EmployeeAttendanceReportRequest? Captured { get; private set; }

        public Task<Result<EmployeeAttendanceReportResponse>> GetReportAsync(
            EmployeeAttendanceReportRequest request,
            CancellationToken cancellationToken = default)
        {
            Captured = request;
            return Task.FromResult(
                Result<EmployeeAttendanceReportResponse>.Failure(
                    Error.Validation("test.captured", "captured")));
        }

        public Task<Result<MiniErp.Application.Common.Models.PagedResponse<EmployeeAttendanceResponse>>> GetAllAsync(
            MiniErp.Application.Common.Models.PaginationRequest pagination,
            EmployeeAttendanceFilterRequest? filters = null,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result<EmployeeAttendanceResponse>> GetByIdAsync(
            int id,
            int? fiscalYearId = null,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result<EmployeeAttendanceResponse>> AddAsync(
            EmployeeAttendanceRequest request,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result<List<EmployeeAttendanceResponse>>> AddBulkAsync(
            BulkEmployeeAttendanceRequest request,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result<EmployeeAttendanceResponse>> UpdateAsync(
            int id,
            EmployeeAttendanceUpdateRequest request,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result<List<EmployeeAttendanceResponse>>> UpdateBulkAsync(
            BulkEmployeeAttendanceUpdateRequest request,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result> DeleteAsync(
            int id,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result> DeleteBulkAsync(
            BulkEmployeeAttendanceDeleteRequest request,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Result<IReadOnlyList<MiniErp.Application.Common.Models.SelectResponse>>> GetEmployeeSelectAsync(
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class CapturingPayrollReportService : IPayrollReportService
    {
        public (DateOnly Start, DateOnly End)? Captured { get; private set; }

        public Task<Result<PayrollReportResponse>> BuildReportAsync(
            DateOnly startDate,
            DateOnly endDate,
            int? employeeId = null,
            bool? isMoved = null,
            WorkPlaceStatus? workPlaceStatus = null,
            string? placeName = null,
            int? fiscalYearId = null,
            CancellationToken cancellationToken = default)
        {
            Captured = (startDate, endDate);
            return Task.FromResult(
                Result<PayrollReportResponse>.Failure(
                    Error.Validation("test.captured", "captured")));
        }
    }

    private sealed class QaTestDatabase : IAsyncDisposable
    {
        private readonly SqliteConnection connection;

        private QaTestDatabase(
            SqliteConnection connection,
            ApplicationDbContext context)
        {
            this.connection = connection;
            Context = context;
        }

        public ApplicationDbContext Context { get; }

        public PartnerItemReportService CreatePartnerItemReportService() =>
            new(Context, new TestCurrentCompanyContext(1));

        public static async Task<QaTestDatabase> CreateAsync()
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
                VALUES (1, 'QA Company', 'Address', 'CR', 'TAX',
                    'Manager', randomblob(8), 'test', '2026-01-01', 'test', 0);

                INSERT INTO CompanySettings (CompanyId, BaseCurrency, StockBalanceCheckMode)
                VALUES (1, 1, 1);

                INSERT INTO FiscalYears (
                    Id, CompanyId, Name, StartDate, EndDate, Status, IsCurrent,
                    RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted)
                VALUES (1, 1, '2026', '2026-01-01', '2026-12-31', 1, 1,
                    randomblob(8), 'test', '2026-01-01', 'test', 0);

                INSERT INTO BusinessPartners (
                    Id, CompanyId, Code, Name, Currency, CreditLimit,
                    IsActive, Special, CreatedById, CreatedOn, CreatedByPc,
                    IsDeleted)
                VALUES (1, 1, 'BP-1', 'QA Partner', 1, 0, 1, 0,
                    'test', '2026-01-01', 'test', 0);

                INSERT INTO Stores (
                    Id, CompanyId, Code, Name, BusinessPartnerId,
                    IsContainerStore, IsActive,
                    CreatedById, CreatedOn, CreatedByPc, IsDeleted)
                VALUES (1, 1, 'ST-1', 'Main Store', NULL, 0, 1,
                        'test', '2026-01-01', 'test', 0),
                       (2, 1, 'ST-C', 'Containers', 1, 1, 1,
                        'test', '2026-01-01', 'test', 0);
                """);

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
            return new QaTestDatabase(connection, context);
        }

        public async Task SeedPartnerInvoicesAsync(int lineCount)
        {
            for (var index = 0; index < lineCount; index++)
            {
                // One line per invoice: the schema keeps a single line per
                // item per invoice (UX_InvoiceLines_Company_Invoice_Item).
                var invoice = new Invoice
                {
                    CompanyId = 1,
                    FiscalYearId = 1,
                    InvoiceNumber = $"INV-QA-{index + 1}",
                    InvoiceType = InvoiceType.Sales,
                    InvoiceDate = new DateOnly(2026, 1, 10 + index),
                    BusinessPartnerId = 1,
                    StoreId = 1
                };
                var line = new InvoiceLine
                {
                    CompanyId = 1,
                    ItemId = 1,
                    ItemName = "Sugar",
                    ItemUnitId = 1,
                    Count = 1,
                    Weight = index + 1m,
                    Price = 10m
                };
                line.CalculateAmounts();
                invoice.Lines.Add(line);
                invoice.CalculateTotal();
                Context.Invoices.Add(invoice);
            }

            await Context.SaveChangesAsync();
            Context.ChangeTracker.Clear();
        }

        public async ValueTask DisposeAsync()
        {
            await Context.DisposeAsync();
            await connection.DisposeAsync();
        }
    }
}
