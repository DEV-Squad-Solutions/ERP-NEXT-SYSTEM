using System.Diagnostics;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.AccountingReadiness;
using MiniErp.Application.Features.Dashboard;
using MiniErp.Application.Features.Kpis;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.Dashboard;
using MiniErp.Infrastructure.Services.ProfitabilityReports;
using MiniErp.Tests.Seeding;
using Xunit.Abstractions;

namespace MiniErp.Tests.Kpis;

/// <summary>
/// Opt-in volume check (set ERP_VOLUME_INVOICES, e.g. 3000): copies seeded invoices and their lines
/// in raw SQL up to that many extra rows, then times the dashboard KPIs and compares net sales with
/// an independent SQL sum. SQLite in memory, synthetic data, so it proves logic and scaling shape only.
/// </summary>
public sealed class InvoiceVolumeTests(ITestOutputHelper output)
{
    private sealed class FixedCompany(int id) : ICurrentCompanyContext { public int CompanyId => id; }

    private sealed class ReadyAccounting : IAccountingReadinessService
    {
        public Task<Result<AccountingReadinessResponse>> GetAsync(int fiscalYearId, int pageNumber = 1, int pageSize = 50, CancellationToken cancellationToken = default) =>
            Task.FromResult(Result<AccountingReadinessResponse>.Success(new AccountingReadinessResponse(
                fiscalYearId, "x", new DateOnly(2000, 1, 1), new DateOnly(2100, 1, 1), true,
                0, 0, 0, 0, 0, 0, 0, 0, 0, [], [], 0, 1, 50)));
        public Task<Result<AccountingBackfillResponse>> BackfillAsync(int fiscalYearId, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private static List<string> Columns(SqliteConnection c, string table)
    {
        using var cmd = c.CreateCommand();
        cmd.CommandText = $"PRAGMA table_info(\"{table}\")";
        using var r = cmd.ExecuteReader();
        var cols = new List<string>();
        while (r.Read()) cols.Add(r.GetString(1));
        return cols;
    }

    private static void Exec(SqliteConnection c, string sql)
    {
        using var cmd = c.CreateCommand();
        cmd.CommandText = sql;
        cmd.ExecuteNonQuery();
    }

    private static double Scalar(SqliteConnection c, string sql)
    {
        using var cmd = c.CreateCommand();
        cmd.CommandText = sql;
        var r = cmd.ExecuteScalar();
        return r is null or DBNull ? 0 : Convert.ToDouble(r);
    }

    [Fact]
    public async Task Dashboard_kpis_stay_correct_and_fast_with_thousands_of_invoices()
    {
        if (!int.TryParse(Environment.GetEnvironmentVariable("ERP_VOLUME_INVOICES"), out var extra)) return;
        var (provider, connection, _) = await VolumeSeedFixture.CreateAsync(10, output);
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var invCols = Columns(connection, "Invoices");
        var lineCols = Columns(connection, "InvoiceLines");
        var invSel = string.Join(",", invCols.Where(c => c != "Id").Select(c => c == "InvoiceNumber" ? "InvoiceNumber || '-V' || $n" : $"\"{c}\""));
        var invIns = string.Join(",", invCols.Where(c => c != "Id").Select(c => $"\"{c}\""));
        var lineSel = string.Join(",", lineCols.Where(c => c != "Id").Select(c => c == "InvoiceId" ? "$new" : $"\"{c}\""));
        var lineIns = string.Join(",", lineCols.Where(c => c != "Id").Select(c => $"\"{c}\""));
        var sources = new List<long>();
        using (var cmd = connection.CreateCommand())
        {
            cmd.CommandText = "SELECT Id FROM Invoices ORDER BY Id";
            using var r = cmd.ExecuteReader();
            while (r.Read()) sources.Add(r.GetInt64(0));
        }
        Assert.NotEmpty(sources);
        var before = Scalar(connection, "SELECT COUNT(*) FROM Invoices");

        var sw = Stopwatch.StartNew();
        using (var tx = connection.BeginTransaction())
        {
            for (var n = 0; n < extra; n++)
            {
                var src = sources[n % sources.Count];
                using var ins = connection.CreateCommand();
                ins.Transaction = tx;
                ins.CommandText = $"INSERT INTO Invoices ({invIns}) SELECT {invSel} FROM Invoices WHERE Id=$src; SELECT last_insert_rowid();";
                ins.Parameters.AddWithValue("$src", src);
                ins.Parameters.AddWithValue("$n", n);
                var newId = (long)ins.ExecuteScalar()!;
                using var lines = connection.CreateCommand();
                lines.Transaction = tx;
                lines.CommandText = $"INSERT INTO InvoiceLines ({lineIns}) SELECT {lineSel} FROM InvoiceLines WHERE InvoiceId=$src";
                lines.Parameters.AddWithValue("$src", src);
                lines.Parameters.AddWithValue("$new", newId);
                lines.ExecuteNonQuery();
            }
            tx.Commit();
        }
        output.WriteLine($"copied {extra} invoices in {sw.Elapsed.TotalSeconds:0.0}s; Invoices {before} -> {Scalar(connection, "SELECT COUNT(*) FROM Invoices")}, InvoiceLines {Scalar(connection, "SELECT COUNT(*) FROM InvoiceLines")}");

        var companyId = (int)Scalar(connection, "SELECT CompanyId FROM Invoices GROUP BY CompanyId ORDER BY COUNT(*) DESC LIMIT 1");
        var company = new FixedCompany(companyId);
        var dash = new DashboardService(db, company, new ProfitabilityReportService(db, company), new ReadyAccounting(), TimeProvider.System);
        sw.Restart();
        var result = await new KpiService(dash).GetAsync(new DashboardFilterRequest());
        output.WriteLine($"KPIs in {sw.Elapsed.TotalSeconds:0.00}s for company {companyId}");
        Assert.True(result.IsSuccess);
        var k = result.Value;
        decimal V(string code) => k.Items.Single(i => i.Code == code).Value!.Value;
        string scope2 = $"WHERE CompanyId={companyId} AND FiscalYearId={k.FiscalYearId} AND InvoiceDate>='{k.FromDate:yyyy-MM-dd}' AND InvoiceDate<='{k.ToDate:yyyy-MM-dd}'";
        double Sum(int t) => Scalar(connection, $"SELECT SUM(CAST(BaseTotal AS REAL)) FROM Invoices {scope2} AND InvoiceType={t}");
        Assert.Equal(Sum(1) - Sum(3), (double)V("net_sales"), 2);
        Assert.Equal(Sum(2) - Sum(4), (double)V("net_purchases"), 2);
        output.WriteLine($"net_sales={V("net_sales"):N2} matches SQL {Sum(1) - Sum(3):N2}");
        Assert.True(sw.Elapsed.TotalSeconds < 30, "KPIs too slow");
        await provider.DisposeAsync();
        connection.Dispose();
    }
}
