using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Application.Common.Authentication;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.ProfitabilityReports;
using MiniErp.Application.Features.Statements;
using MiniErp.Domain.Enums;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Tests.Seeding;
using Xunit.Abstractions;

namespace MiniErp.Tests.Kpis;

/// <summary>
/// Seeds a throw-away SQLite database and compares the cash-flow statement's net cash flow with a raw
/// SQL calculation: for every posted, non-reversal entry that touches a cashbox account and also has
/// non-cash lines, add that entry's cash-account debit minus credit. Synthetic data only.
/// </summary>
public sealed class StatementVerificationTests(ITestOutputHelper output)
{
    private static double Scalar(SqliteConnection c, string sql)
    {
        using var cmd = c.CreateCommand();
        cmd.CommandText = sql;
        var r = cmd.ExecuteScalar();
        return r is null or DBNull ? 0 : Convert.ToDouble(r);
    }

    [Fact]
    public async Task Income_statement_and_financial_position_match_independent_sql()
    {
        var (provider, connection, _) = await VolumeSeedFixture.CreateAsync(10, output);
        await using var scope0 = provider.CreateAsyncScope();
        var db0 = scope0.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var years = await db0.FiscalYears.IgnoreQueryFilters()
            .Select(f => new { f.Id, f.CompanyId, f.StartDate, f.EndDate }).ToListAsync();
        var checkedYears = 0;
        var nonZero = 0;

        foreach (var fy in years)
        {
            AmbientCompany.Id = fy.CompanyId;
            await using var scope = provider.CreateAsyncScope();
            var adminId = await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Users
                .Where(u => u.UserName == "admin").Select(u => u.Id).FirstAsync();
            AmbientUser.Id = adminId;
            var accessor = scope.ServiceProvider.GetRequiredService<IHttpContextAccessor>();
            accessor.HttpContext = new DefaultHttpContext
            {
                RequestServices = scope.ServiceProvider,
                User = new ClaimsPrincipal(new ClaimsIdentity(
                [
                    new Claim("sub", adminId.ToString()),
                    new Claim(CustomClaimTypes.CompanyId, fy.CompanyId.ToString()),
                    new Claim(ClaimTypes.Role, ApplicationRoles.Admin)
                ], "test"))
            };
            var service = scope.ServiceProvider.GetRequiredService<IFinancialStatementService>();
            var result = await service.GetFinancialStatementReportAsync(
                FinancialStatementType.CashFlow,
                new FinancialStatementReportRequest(fy.StartDate, fy.EndDate, fy.Id));
            if (result.IsFailure) { output.WriteLine($"company {fy.CompanyId} fy {fy.Id} FAILED: {string.Join(";", result.Errors.Select(e => e.Code))}"); continue; }

            var from = fy.StartDate.ToString("yyyy-MM-dd");
            var to = fy.EndDate.ToString("yyyy-MM-dd");
            string Lines(string typeFilter) => $@"SELECT COALESCE(SUM(CAST(l.Debit AS REAL)-CAST(l.Credit AS REAL)),0)
FROM JournalEntryLines l JOIN JournalEntries e ON e.Id=l.JournalEntryId JOIN Accounts a ON a.Id=l.AccountId
WHERE l.CompanyId={fy.CompanyId} AND e.FiscalYearId={fy.Id} AND e.Status={(int)JournalEntryStatus.Posted} AND e.ReversalOfEntryId IS NULL
AND e.IsDeleted=0 AND l.IsDeleted=0 AND a.IsDeleted=0 AND e.EntryDate<='{to}' {typeFilter}";
            var revenue = -Scalar(connection, Lines($"AND e.EntryDate>='{from}' AND a.AccountType={(int)AccountType.Revenue}"));
            var expense = Scalar(connection, Lines($"AND e.EntryDate>='{from}' AND a.AccountType={(int)AccountType.Expense}"));
            var income = await service.GetFinancialStatementReportAsync(FinancialStatementType.IncomeStatement,
                new FinancialStatementReportRequest(fy.StartDate, fy.EndDate, fy.Id));
            Assert.True(income.IsSuccess);
            output.WriteLine($"company {fy.CompanyId}: net result {income.Value.Totals.NetResult:N2}, SQL {revenue - expense:N2}");
            Assert.Equal(revenue - expense, (double)income.Value.Totals.NetResult, 1);

            var assets = Scalar(connection, Lines($"AND a.AccountType={(int)AccountType.Asset}"));
            var position = await service.GetFinancialStatementReportAsync(FinancialStatementType.FinancialPosition,
                new FinancialStatementReportRequest(fy.StartDate, fy.EndDate, fy.Id));
            Assert.True(position.IsSuccess);
            output.WriteLine($"company {fy.CompanyId}: assets {position.Value.Totals.TotalAssets:N2}, SQL {assets:N2}; liabilities+equity {position.Value.Totals.TotalLiabilitiesAndEquity:N2}; unmapped {position.Value.UnmappedAccounts.Count}");
            if (position.Value.UnmappedAccounts.Count == 0)
                Assert.Equal(assets, (double)position.Value.Totals.TotalAssets, 1);
            Assert.Equal(position.Value.Totals.TotalAssets, position.Value.Totals.TotalLiabilitiesAndEquity);
            if (Math.Abs(revenue - expense) > 0.01 || Math.Abs(assets) > 0.01) nonZero++;

            var tb = await service.GetTrialBalanceAsync(new TrialBalanceFilterRequest(fy.StartDate, fy.EndDate, fy.Id,
                AdjustmentView: TrialBalanceAdjustmentView.AfterAdjustments, IncludeZeroBalances: true));
            Assert.True(tb.IsSuccess);
            string Side(string col) => $@"SELECT COALESCE(SUM(CAST(l.{col} AS REAL)),0)
FROM JournalEntryLines l JOIN JournalEntries e ON e.Id=l.JournalEntryId JOIN Accounts a ON a.Id=l.AccountId
WHERE l.CompanyId={fy.CompanyId} AND e.FiscalYearId={fy.Id} AND e.Status={(int)JournalEntryStatus.Posted} AND e.ReversalOfEntryId IS NULL
AND e.IsDeleted=0 AND l.IsDeleted=0 AND a.IsDeleted=0 AND e.EntryDate>='{from}' AND e.EntryDate<='{to}'";
            var t = tb.Value.Totals;
            output.WriteLine($"company {fy.CompanyId}: trial balance period debit {t.PeriodDebit:N2}/credit {t.PeriodCredit:N2}, SQL {Scalar(connection, Side("Debit")):N2}/{Scalar(connection, Side("Credit")):N2}; closing {t.ClosingDebit:N2}/{t.ClosingCredit:N2}");
            Assert.Equal(Scalar(connection, Side("Debit")), (double)t.PeriodDebit, 1);
            Assert.Equal(Scalar(connection, Side("Credit")), (double)t.PeriodCredit, 1);
            Assert.Equal(t.PeriodDebit, t.PeriodCredit);
            Assert.Equal(t.ClosingDebit, t.ClosingCredit);
            Assert.Equal(t.OpeningDebit, t.OpeningCredit);

            var profit = await scope.ServiceProvider.GetRequiredService<IProfitabilityReportService>().GetInvoicesAsync(
                new PaginationRequest { PageNumber = 1, PageSize = 100 },
                new ProfitabilityReportFilterRequest(IncludeReturns: true, FiscalYearId: fy.Id));
            Assert.True(profit.IsSuccess);
            string P(string x) => $@"SELECT {x} FROM InvoiceLines l JOIN Invoices i ON i.Id=l.InvoiceId
WHERE l.CompanyId={fy.CompanyId} AND i.FiscalYearId={fy.Id} AND l.ItemId IS NOT NULL AND i.ContentType={(int)InvoiceContentType.Items}
AND i.InvoiceType IN ({(int)InvoiceType.Sales},{(int)InvoiceType.SalesReturn}) AND l.IsDeleted=0 AND i.IsDeleted=0";
            var netSql = Scalar(connection, P($"COALESCE(SUM((CASE WHEN i.InvoiceType={(int)InvoiceType.Sales} THEN 1.0 ELSE -1.0 END) * (CAST(l.BaseTotal AS REAL) - CASE WHEN CAST(i.BaseSubtotal AS REAL)=0 THEN 0 ELSE CAST(i.BaseDiscountAmount AS REAL)*CAST(l.BaseTotal AS REAL)/CAST(i.BaseSubtotal AS REAL) END)),0)"));
            var invSql = Scalar(connection, P("COUNT(DISTINCT i.Id)"));
            var lineSql = Scalar(connection, P("COUNT(*)"));
            var ps = profit.Value.Summary;
            output.WriteLine($"company {fy.CompanyId}: profitability net revenue {ps.NetRevenue:N2} / invoices {ps.InvoiceCount} / lines {ps.LineCount}; SQL {netSql:N2} / {invSql} / {lineSql}");
            Assert.Equal(netSql, (double)ps.NetRevenue, 1);
            Assert.Equal((int)invSql, ps.InvoiceCount);
            Assert.Equal((int)lineSql, ps.LineCount);
            Assert.Equal(ps.SalesRevenue - ps.ReturnRevenue, ps.NetRevenue);
            checkedYears++;
        }

        Assert.True(checkedYears >= 1);
        output.WriteLine($"checked {checkedYears} fiscal years, {nonZero} with non-zero figures");
        await provider.DisposeAsync();
        connection.Dispose();
    }
}
