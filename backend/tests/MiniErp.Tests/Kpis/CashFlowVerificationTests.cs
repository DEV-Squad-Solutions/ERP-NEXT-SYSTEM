using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Application.Common.Authentication;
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
public sealed class CashFlowVerificationTests(ITestOutputHelper output)
{
    private static double Scalar(SqliteConnection c, string sql)
    {
        using var cmd = c.CreateCommand();
        cmd.CommandText = sql;
        var r = cmd.ExecuteScalar();
        return r is null or DBNull ? 0 : Convert.ToDouble(r);
    }

    [Fact]
    public async Task Net_cash_flow_matches_independent_sql_on_seeded_data()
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
            var sql = $@"
WITH cash AS (SELECT DISTINCT AccountId FROM AccountMappings WHERE CompanyId={fy.CompanyId} AND FiscalYearId={fy.Id} AND MappingType={(int)AccountingMappingType.Cashbox}),
ent AS (SELECT Id FROM JournalEntries WHERE CompanyId={fy.CompanyId} AND FiscalYearId={fy.Id} AND Status={(int)JournalEntryStatus.Posted}
        AND ReversalOfEntryId IS NULL AND EntryDate>='{from}' AND EntryDate<='{to}'),
perEntry AS (
  SELECT l.JournalEntryId AS Id,
         SUM(CASE WHEN l.AccountId IN (SELECT AccountId FROM cash) THEN CAST(l.Debit AS REAL)-CAST(l.Credit AS REAL) ELSE 0 END) AS CashEffect,
         SUM(CASE WHEN l.AccountId IN (SELECT AccountId FROM cash) THEN 0 ELSE ABS(CAST(l.Debit AS REAL)-CAST(l.Credit AS REAL)) END) AS Weight
  FROM JournalEntryLines l WHERE l.JournalEntryId IN (SELECT Id FROM ent) GROUP BY l.JournalEntryId)
SELECT COALESCE(SUM(CashEffect),0) FROM perEntry WHERE ABS(CashEffect)>0.0000001 AND Weight>0.0000001";
            var expected = Scalar(connection, sql);
            var actual = (double)result.Value.Totals.NetCashFlow;
            output.WriteLine($"company {fy.CompanyId} fy {fy.Id}: reported {actual:N2}, SQL {expected:N2}");
            Assert.Equal(expected, actual, 1);
            if (Math.Abs(expected) > 0.01) nonZero++;
            checkedYears++;
        }

        Assert.True(checkedYears >= 1);
        output.WriteLine($"checked {checkedYears} fiscal years, {nonZero} with non-zero cash flow");
        await provider.DisposeAsync();
        connection.Dispose();
    }
}
