using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.Setup;

namespace MiniErp.Tests.Setup;

/// <summary>
/// The first-run import gate: allowed by configuration, never on a hosted
/// deployment, and only into a database with no business rows at all.
/// </summary>
public sealed class SetupImportGuardTests
{
    [Fact]
    public async Task Refuses_when_the_installation_does_not_allow_it()
    {
        await using var database = await GuardDatabase.CreateAsync(allowImport: false);

        var result = await database.Guard().EnsureAllowedAsync();

        Assert.True(result.IsFailure);
        Assert.Equal("Setup.ImportDisabled", result.Error.Code);
    }

    [Fact]
    public async Task Refuses_on_production_even_when_the_installation_allows_it()
    {
        await using var database = await GuardDatabase.CreateAsync(
            allowImport: true,
            environment: "Production");

        var result = await database.Guard().EnsureAllowedAsync();

        Assert.True(result.IsFailure);
        Assert.Equal("Setup.ImportDisabledOnHosted", result.Error.Code);
    }

    [Fact]
    public async Task Allows_a_blank_database_when_the_installation_allows_it()
    {
        await using var database = await GuardDatabase.CreateAsync(allowImport: true);

        var result = await database.Guard().EnsureAllowedAsync();

        Assert.True(result.IsSuccess);
    }

    [Fact]
    public async Task Refuses_business_rows_even_when_no_admin_exists()
    {
        await using var database = await GuardDatabase.CreateAsync(allowImport: true);
        await database.AddCompanyAsync();

        var result = await database.Guard().EnsureAllowedAsync();

        Assert.True(result.IsFailure);
        Assert.Equal("Setup.TargetNotEmpty", result.Error.Code);
        Assert.Contains("Companies", result.Error.Description);
    }

    [Fact]
    public async Task Refuses_when_a_user_exists()
    {
        await using var database = await GuardDatabase.CreateAsync(allowImport: true);
        await database.AddUserAsync("admin");

        var result = await database.Guard().EnsureAllowedAsync();

        Assert.True(result.IsFailure);
        Assert.Equal("Setup.TargetNotEmpty", result.Error.Code);
        Assert.Contains("Users", result.Error.Description);
    }

    private sealed class GuardDatabase : IAsyncDisposable
    {
        private GuardDatabase(SqliteConnection connection, ApplicationDbContext context, IConfiguration configuration)
        {
            Connection = connection;
            Context = context;
            Configuration = configuration;
        }

        private SqliteConnection Connection { get; }

        private ApplicationDbContext Context { get; }

        private IConfiguration Configuration { get; }

        public static async Task<GuardDatabase> CreateAsync(bool allowImport, string? environment = null)
        {
            var connection = new SqliteConnection("Data Source=:memory:");
            await connection.OpenAsync();

            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseSqlite(connection)
                .Options;
            var context = new ApplicationDbContext(options);
            await context.Database.EnsureCreatedAsync();

            var settings = new Dictionary<string, string?>
            {
                ["Setup:AllowFirstRunImport"] = allowImport ? "true" : "false",
            };
            if (environment is not null)
            {
                settings["ASPNETCORE_ENVIRONMENT"] = environment;
            }

            var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
            return new GuardDatabase(connection, context, configuration);
        }

        public SetupImportGuard Guard() => new(Context, Configuration);

        public Task ExecuteAsync(string sql) => Context.Database.ExecuteSqlRawAsync(sql);

        public Task AddCompanyAsync() => Context.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO Companies (Id, Name, Address, CommercialRegister, TaxNumber,
                ManagerName, IsActive, RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted)
            VALUES (1, 'شركة', 'عنوان', 'CR-1', 'TAX-1', 'مدير', 1, X'01',
                'test', '2026-01-01', 'test', 0);
            """);

        public async Task AddUserAsync(string userName)
        {
            Context.Users.Add(new MiniErp.Infrastructure.Identity.ApplicationUser
            {
                UserName = userName,
                NormalizedUserName = userName.ToUpperInvariant(),
            });
            await Context.SaveChangesAsync();
        }

        public async ValueTask DisposeAsync()
        {
            await Context.DisposeAsync();
            await Connection.DisposeAsync();
        }
    }
}
