using System.Reflection;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Operations;
using MiniErp.Infrastructure;

namespace MiniErp.Tests.Migrations;

/// <summary>
/// Customer data must survive every upgrade. A migration that drops a table or column, deletes rows, truncates,
/// shrinks a column, makes a nullable column required, or changes a column type can lose or reject existing data.
/// Migrations that already shipped are listed in <see cref="Baseline"/> (reviewed, already applied everywhere).
/// Any NEW migration must be additive. If one truly must not be, the owner has to approve it and the id is added to
/// the baseline in the same commit, with the reason.
/// </summary>
public sealed class AdditiveMigrationGuardTests
{
    // Migrations that existed when this guard was added (2026-12-03). Do not add new ids here without the owner's written approval.
    private static readonly HashSet<string> Baseline = BaselineIds();

    private static HashSet<string> BaselineIds()
    {
        var path = FindFile("Migrations", "destructive-baseline.txt");
        return File.ReadAllLines(path)
            .Select(l => l.Split('#')[0].Trim())
            .Where(l => l.Length > 0)
            .ToHashSet(StringComparer.Ordinal);
    }

    private static string FindFile(string folder, string name)
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, folder, name);
            if (File.Exists(candidate)) return candidate;
            var nested = Path.Combine(dir.FullName, "tests", "MiniErp.Tests", folder, name);
            if (File.Exists(nested)) return nested;
            dir = dir.Parent;
        }
        throw new FileNotFoundException(name);
    }

    private static IEnumerable<(string Id, Migration Migration)> AllMigrations() =>
        typeof(InfrastructureAssemblyMarker).Assembly.GetTypes()
            .Where(t => typeof(Migration).IsAssignableFrom(t) && !t.IsAbstract)
            .Select(t => (Id: t.GetCustomAttribute<MigrationAttribute>()?.Id, Type: t))
            .Where(x => x.Id is not null)
            .OrderBy(x => x.Id, StringComparer.Ordinal)
            .Select(x => (x.Id!, (Migration)Activator.CreateInstance(x.Type)!));

    private static readonly Regex DestructiveSql = new(
        @"\b(DELETE\s+FROM|TRUNCATE|DROP\s+(TABLE|COLUMN|DATABASE|SCHEMA)|ALTER\s+TABLE\s+\S+\s+DROP\s+COLUMN)\b",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>Returns a human-readable list of what in this migration's Up() can lose or reject existing data.</summary>
    internal static IReadOnlyList<string> Risks(Migration migration)
    {
        var risks = new List<string>();
        foreach (var op in migration.UpOperations)
        {
            switch (op)
            {
                case DropTableOperation d: risks.Add($"DropTable {d.Name}"); break;
                case DropColumnOperation d: risks.Add($"DropColumn {d.Table}.{d.Name}"); break;
                case DeleteDataOperation d: risks.Add($"DeleteData {d.Table}"); break;
                case DropSchemaOperation d: risks.Add($"DropSchema {d.Name}"); break;
                case AlterColumnOperation a:
                    if (a.OldColumn.ClrType != a.ClrType)
                        risks.Add($"AlterColumn type {a.Table}.{a.Name}: {a.OldColumn.ClrType.Name} -> {a.ClrType.Name}");
                    else if (a.MaxLength is { } n && a.OldColumn.MaxLength is { } o && n < o)
                        risks.Add($"AlterColumn shrinks {a.Table}.{a.Name}: {o} -> {n}");
                    else if (!a.IsNullable && a.OldColumn.IsNullable && a.DefaultValue is null && a.DefaultValueSql is null)
                        risks.Add($"AlterColumn nullable -> required without default {a.Table}.{a.Name}");
                    break;
                case SqlOperation s when DestructiveSql.IsMatch(s.Sql):
                    risks.Add("Sql: " + DestructiveSql.Match(s.Sql).Value);
                    break;
            }
        }
        return risks;
    }

    [Fact]
    public void NewMigrations_AreAdditiveOnly()
    {
        var offenders = AllMigrations()
            .Where(m => !Baseline.Contains(m.Id))
            .Select(m => (m.Id, Risks: Risks(m.Migration)))
            .Where(x => x.Risks.Count > 0)
            .Select(x => $"{x.Id}: {string.Join("; ", x.Risks)}")
            .ToList();

        Assert.True(offenders.Count == 0,
            "Destructive migration operations can wipe or reject customer data on upgrade. Make the migration additive " +
            "(new nullable column or column with a default, copy data before dropping anything). Offenders:\n" +
            string.Join("\n", offenders));
    }

    [Fact]
    public void Baseline_ListsOnlyRealMigrationsThatAreStillRisky()
    {
        var all = AllMigrations().ToDictionary(m => m.Id, m => m.Migration);
        foreach (var id in Baseline)
        {
            Assert.True(all.ContainsKey(id), $"Baseline lists {id}, which is not a migration.");
            Assert.True(Risks(all[id]).Count > 0, $"{id} has no destructive operation any more; remove it from the baseline.");
        }
    }

    [Fact]
    public void Guard_CatchesEveryKindOfDestructiveOperation()
    {
        var m = new FakeMigration(b =>
        {
            b.DropTable("T");
            b.DropColumn("C", "T2");
            b.DeleteData("T3", "Id", 1);
            b.Sql("DELETE FROM X");
            b.Sql("TRUNCATE TABLE X");
            b.AlterColumn<string>("Name", "T4", maxLength: 10, oldClrType: typeof(string), oldMaxLength: 50);
            b.AlterColumn<int>("N", "T5", oldClrType: typeof(string));
            b.AlterColumn<string>("R", "T6", nullable: false, oldClrType: typeof(string), oldNullable: true);
        });
        Assert.Equal(8, Risks(m).Count);
    }

    [Fact]
    public void Guard_AllowsAdditiveOperations()
    {
        var m = new FakeMigration(b =>
        {
            b.AddColumn<string>("New", "T", nullable: true);
            b.AddColumn<int>("N", "T", nullable: false, defaultValue: 0);
            b.CreateTable("N", t => new { Id = t.Column<int>() }, constraints: t => { t.PrimaryKey("PK_N", x => x.Id); });
            b.CreateIndex("IX", "T", "New");
            b.Sql("UPDATE T SET New = 'x' WHERE New IS NULL");
            b.AlterColumn<string>("Name", "T", maxLength: 200, oldClrType: typeof(string), oldMaxLength: 100);
            b.AlterColumn<string>("Opt", "T", nullable: true, oldClrType: typeof(string), oldNullable: false);
        });
        Assert.Empty(Risks(m));
    }

    private sealed class FakeMigration(Action<MigrationBuilder> up) : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder) => up(migrationBuilder);
    }
}
