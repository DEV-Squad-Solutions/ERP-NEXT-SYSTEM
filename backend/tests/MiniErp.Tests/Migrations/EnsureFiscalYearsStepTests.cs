using System.Text.RegularExpressions;
using MiniErp.Infrastructure.Migrations;

namespace MiniErp.Tests.Migrations;

public sealed class EnsureFiscalYearsStepTests
{
    [Fact]
    public void Sql_OnlyInsertsFiscalYears_ForCompaniesWithoutOne()
    {
        var sql = EnsureFiscalYearsStep.BuildSql();

        Assert.Contains("INSERT INTO FiscalYears", sql);
        Assert.Contains("WHERE NOT EXISTS", sql);
        Assert.DoesNotMatch(new Regex(@"\b(DELETE|UPDATE|DROP|TRUNCATE)\b", RegexOptions.IgnoreCase), sql);
    }

    [Fact]
    public void Sql_CoversEveryTableTheFiscalYearBackfillChecks()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        string? file = null;
        while (dir is not null && file is null)
        {
            var candidate = Path.Combine(dir.FullName, "src", "MiniErp.Infrastructure", "Migrations",
                "20260926165941_AddFiscalYearOwnershipToTransactions.cs");
            if (File.Exists(candidate)) file = candidate;
            dir = dir.Parent;
        }
        Assert.NotNull(file);
        var source = File.ReadAllText(file!);
        var sql = EnsureFiscalYearsStep.BuildSql();
        var tables = Regex.Matches(source, "BackfillFiscalYear\\(\\s*migrationBuilder,\\s*\"(\\w+)\",\\s*\"(\\w+)\"")
            .Select(m => (m.Groups[1].Value, m.Groups[2].Value)).ToList();
        Assert.NotEmpty(tables);
        foreach (var (table, column) in tables)
        {
            Assert.Contains($"CAST([{column}] AS date) AS D FROM [{table}]", sql);
        }
    }
}
