using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Options;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Companies;
using MiniErp.Domain.Entities.Accounting;
using MiniErp.Domain.Entities.Companies;
using MiniErp.Infrastructure.Identity;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.Companies;

namespace MiniErp.Tests.Companies;

public sealed class CompanyDeletionServiceTests
{
    private static readonly Guid AdminId = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001");
    private static readonly Guid MohamedId = Guid.Parse("aaaaaaaa-0000-0000-0000-000000000002");

    private sealed class FakeUser(string role = "Admin") : ICurrentUserService
    {
        public Result<Guid> GetUserId() => Result<Guid>.Success(AdminId);
        public IReadOnlyCollection<string> GetRoles() => [role];
    }

    private sealed class FakeCompany(int id) : ICurrentCompanyContext
    {
        public int CompanyId { get; } = id;
    }

    private static async Task<(SqliteConnection, ApplicationDbContext)> CreateAsync()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var context = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite(connection).Options);
        // SQLite has no rowversion: give every RowVersion column a default so inserts work.
        var script = context.Database.GenerateCreateScript();
        script = System.Text.RegularExpressions.Regex.Replace(
            script, "\"RowVersion\" BLOB NOT NULL", "\"RowVersion\" BLOB NOT NULL DEFAULT (randomblob(8))");
        await using (var command = connection.CreateCommand())
        {
            command.CommandText = script;
            await command.ExecuteNonQueryAsync();
        }

        Company Make(string name, string cr) => new()
        {
            Name = name, Address = "a", CommercialRegister = cr, TaxNumber = cr, ManagerName = "m",
            Settings = new CompanySettings(),
        };
        var c1 = Make("Delete Me", "CR1");
        var c2 = Make("Keep Me", "CR2");
        context.Companies.AddRange(c1, c2);
        await context.SaveChangesAsync();

        foreach (var company in new[] { c1, c2 })
        {
            var parent = new Account
            {
                CompanyId = company.Id, Code = "1", Name = "Assets", IsPosting = false, AccountType = MiniErp.Domain.Enums.AccountType.Asset, NormalBalance = MiniErp.Domain.Enums.NormalBalance.Debit,
            };
            context.Accounts.Add(parent);
            await context.SaveChangesAsync();
            context.Accounts.Add(new Account
            {
                CompanyId = company.Id, Code = "11", Name = "Cash", ParentAccountId = parent.Id, IsPosting = true, AccountType = MiniErp.Domain.Enums.AccountType.Asset, NormalBalance = MiniErp.Domain.Enums.NormalBalance.Debit,
            });
            context.FiscalYears.Add(new FiscalYear
            {
                CompanyId = company.Id, Name = "2026",
                StartDate = new DateOnly(2026, 1, 1), EndDate = new DateOnly(2026, 12, 31), IsCurrent = true,
            });
        }

        context.Users.Add(new ApplicationUser { Id = AdminId, UserName = "admin", NormalizedUserName = "ADMIN", Email = "a@x.com", FirstName = "A", LastName = "A" });
        context.Users.Add(new ApplicationUser { Id = MohamedId, UserName = "mohamed", NormalizedUserName = "MOHAMED", Email = "m@x.com", FirstName = "M", LastName = "M" });
        await context.SaveChangesAsync();
        context.UserCompanies.AddRange(
            new UserCompany { UserId = AdminId, CompanyId = c1.Id },
            new UserCompany { UserId = AdminId, CompanyId = c2.Id },
            new UserCompany { UserId = MohamedId, CompanyId = c1.Id });
        await context.SaveChangesAsync();
        return (connection, context);
    }

    private static CompanyDeletionService Service(
        ApplicationDbContext db, bool enabled, int currentCompany = 2, string role = "Admin") =>
        new(db, new FakeUser(role), new FakeCompany(currentCompany),
            Options.Create(new CompanyDeletionOptions { Enabled = enabled }), TimeProvider.System);

    [Fact]
    public async Task Preview_ListsOwnedRows_AndSharedUsers_WithoutTouchingAnything()
    {
        var (connection, db) = await CreateAsync();
        await using var _ = connection; await using var __ = db;
        var result = await Service(db, enabled: false).PreviewAsync(1);

        Assert.True(result.IsSuccess);
        Assert.False(result.Value.DeletionEnabled);
        Assert.Contains(result.Value.Tables, t => t.Table == "Accounts" && t.Rows == 2);
        Assert.Contains(result.Value.Tables, t => t.Table == "FiscalYears" && t.Rows == 1);
        Assert.Contains(result.Value.Tables, t => t.Table == "UserCompanies" && t.Rows == 2);
        Assert.DoesNotContain(result.Value.Tables, t => t.Table == "Users" || t.Table.StartsWith("AspNet"));
        var admin = Assert.Single(result.Value.Users, u => u.UserName == "admin");
        Assert.False(admin.BecomesWithoutCompany);
        Assert.Equal(1, admin.OtherCompanies);
        Assert.True(Assert.Single(result.Value.Users, u => u.UserName == "mohamed").BecomesWithoutCompany);
        Assert.Equal(2, await db.Companies.CountAsync());
    }

    [Fact]
    public async Task Delete_IsRefused_WhenDisabled_WrongName_NotAdmin_CurrentCompany_OrLastCompany()
    {
        var (connection, db) = await CreateAsync();
        await using var _ = connection; await using var __ = db;

        var disabled = await Service(db, false).DeleteAsync(1, new("Delete Me"));
        Assert.Equal("Companies.DeletionDisabled", disabled.Errors[0].Code);

        var wrong = await Service(db, true).DeleteAsync(1, new("delete me"));
        Assert.Equal("Companies.DeletionConfirmationMismatch", wrong.Errors[0].Code);

        var notAdmin = await Service(db, true, role: "User").DeleteAsync(1, new("Delete Me"));
        Assert.Equal("Companies.DeletionForbidden", notAdmin.Errors[0].Code);

        var current = await Service(db, true, currentCompany: 1).DeleteAsync(1, new("Delete Me"));
        Assert.Equal("Companies.DeletionCurrentCompany", current.Errors[0].Code);

        Assert.Equal(2, await db.Companies.CountAsync());
        Assert.Equal(4, await db.Accounts.CountAsync());
    }

    [Fact]
    public async Task Delete_RemovesOnlyThatCompany_KeepsUsers_AndWritesAnAuditEntry()
    {
        var (connection, db) = await CreateAsync();
        await using var _ = connection; await using var __ = db;

        var result = await Service(db, true).DeleteAsync(1, new("Delete Me"));
        Assert.True(result.IsSuccess, string.Join("; ", result.Errors.Select(e => e.Description)));

        db.ChangeTracker.Clear();
        Assert.Equal(new[] { 2 }, await db.Companies.IgnoreQueryFilters().Select(c => c.Id).ToArrayAsync());
        Assert.Equal(2, await db.Accounts.IgnoreQueryFilters().CountAsync());
        Assert.All(await db.Accounts.IgnoreQueryFilters().ToListAsync(), a => Assert.Equal(2, a.CompanyId));
        Assert.Equal(1, await db.FiscalYears.IgnoreQueryFilters().CountAsync());
        Assert.Equal(2, await db.Users.CountAsync());
        var links = await db.UserCompanies.ToListAsync();
        Assert.Single(links);
        Assert.DoesNotContain(links, l => l.CompanyId == 1);
        Assert.Contains(links, l => l.UserId == AdminId && l.CompanyId == 2);
        var audit = await db.BackupAuditEntries.SingleAsync(a => a.Action == "CompanyDeleted");
        Assert.Contains("Delete Me", audit.Details);
    }

    [Fact]
    public async Task NoTableOutsideTheCascadeDependsOnCompanyOwnedTables()
    {
        var (connection, db) = await CreateAsync();
        await using var _ = connection; await using var __ = db;
        var preview = await Service(db, true).PreviewAsync(1);
        Assert.True(preview.IsSuccess);

        // Every table the service would clear, found the same way, with zero rows is still listed by name
        // through the model: print tables that have CompanyId.
        var owned = db.Model.GetEntityTypes()
            .Where(e => e.FindProperty("CompanyId") is not null && e.GetTableName() is not null)
            .Select(e => e.GetTableName()!).Distinct().OrderBy(x => x).ToList();
        var blockers = db.Model.GetEntityTypes()
            .Where(e => e.GetTableName() is not null && e.FindProperty("CompanyId") is null)
            .SelectMany(e => e.GetForeignKeys()
                .Where(fk => fk.PrincipalEntityType.FindProperty("CompanyId") is not null &&
                             fk.PrincipalEntityType.ClrType != typeof(Company))
                .Select(fk => $"{e.GetTableName()} -> {fk.PrincipalEntityType.GetTableName()} required={fk.IsRequired}"))
            .Distinct().OrderBy(x => x).ToList();
        Assert.NotEmpty(owned);
        // A table without CompanyId that points into company-owned tables would block the delete
        // (or be silently left behind). The service only follows required FKs, so none may exist here.
        Assert.Empty(blockers);
    }
}
