using Microsoft.EntityFrameworkCore.Migrations;

namespace MiniErp.Infrastructure.Migrations;

/// <summary>
/// Upgrade safety: the fiscal-year ownership migration needs a fiscal year that covers every dated transaction.
/// Companies upgraded from a version without fiscal years would otherwise be stuck (the migration stops safely, but stops).
/// For a company that has dated transactions and NO fiscal year at all, this creates one open, current year
/// from Jan 1 of the earliest transaction year to Dec 31 of the latest. It never touches a company that already has a
/// fiscal year and never changes or deletes any existing row.
/// </summary>
public static class EnsureFiscalYearsStep
{
    private static readonly (string Table, string DateColumn)[] Sources =
    [
        ("Invoices", "InvoiceDate"), ("CashVouchers", "VoucherDate"), ("CashboxTransfers", "TransferDate"),
        ("CashboxRevaluations", "RevaluationDate"), ("MonetaryAccountRevaluations", "RevaluationDate"),
        ("PartnerOpeningBalances", "DocumentDate"), ("BusinessPartnerMovements", "MovementDate"),
        ("EmployeeOpeningBalances", "DocumentDate"), ("EmployeeMovements", "MovementDate"),
        ("EmployeeAttendances", "WorkDate"), ("PayrollEntries", "StartDate"), ("DriverTrips", "TripDate"),
        ("StockOpeningBalances", "DocumentDate"), ("StockAdjustments", "DocumentDate"),
        ("StockTransfers", "TransferDate"), ("InventoryCounts", "CountDate"),
        ("ItemMovements", "MovementDate"), ("ContainerMovements", "MovementDate"),
        ("ExchangeRates", "RateDate"),
    ];

    public static string BuildSql()
    {
        var union = string.Join(
            "\n                    UNION ALL\n",
            Sources.Select(s => $"                    SELECT CompanyId, CAST([{s.DateColumn}] AS date) AS D FROM [{s.Table}]"));

        return $"""
            INSERT INTO FiscalYears
                (CompanyId, Name, StartDate, EndDate, Status, IsCurrent,
                 CreatedById, CreatedOn, CreatedByPc, IsDeleted)
            SELECT
                span.CompanyId,
                CASE WHEN YEAR(span.MinDate) = YEAR(span.MaxDate)
                     THEN CONCAT(N'السنة المالية ', YEAR(span.MinDate))
                     ELSE CONCAT(N'السنة المالية ', YEAR(span.MinDate), N' - ', YEAR(span.MaxDate)) END,
                DATEFROMPARTS(YEAR(span.MinDate), 1, 1),
                DATEFROMPARTS(YEAR(span.MaxDate), 12, 31),
                1, 1, N'system-upgrade', SYSUTCDATETIME(), N'migration', 0
            FROM (
                SELECT CompanyId, MIN(D) AS MinDate, MAX(D) AS MaxDate
                FROM (
            {union}
                ) AS dated
                GROUP BY CompanyId
            ) AS span
            WHERE NOT EXISTS (
                SELECT 1 FROM FiscalYears AS existing WHERE existing.CompanyId = span.CompanyId);
            """;
    }

    public static void Add(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(BuildSql());
}
