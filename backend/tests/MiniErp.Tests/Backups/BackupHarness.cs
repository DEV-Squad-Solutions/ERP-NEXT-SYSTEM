using System.Security.Cryptography;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Backups;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class TestClock(DateTime start) : TimeProvider
{
    public DateTime Now { get; set; } = start;
    public override DateTimeOffset GetUtcNow() => new(DateTime.SpecifyKind(Now, DateTimeKind.Utc));
}

public sealed class TestUser(params string[] roles) : ICurrentUserService
{
    public Result<Guid> GetUserId() => Result<Guid>.Success(Guid.Parse("11111111-1111-1111-1111-111111111111"));
    public IReadOnlyCollection<string> GetRoles() => roles;
}

public sealed class TestEnv(string root) : IHostEnvironment
{
    public string EnvironmentName { get; set; } = "Test";
    public string ApplicationName { get; set; } = "Test";
    public string ContentRootPath { get; set; } = root;
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}

/// <summary>A real engine over a SQLite file: backup is a consistent file copy, restore replaces the file. Stands in for SQL Server in tests.</summary>
public sealed class SqliteFileBackupEngine(string dbPath, string name) : IDatabaseBackupEngine
{
    public int FailRestoreTimes { get; set; }
    public int RestoreCalls { get; private set; }

    public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) => Task.FromResult(name);

    public Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        SqliteConnection.ClearAllPools();
        Directory.CreateDirectory(Path.GetDirectoryName(plainFilePath)!);
        using (var src = new SqliteConnection($"Data Source={dbPath};Pooling=False"))
        using (var dst = new SqliteConnection($"Data Source={plainFilePath};Pooling=False"))
        {
            src.Open(); dst.Open();
            src.BackupDatabase(dst);
            using var m = dst.CreateCommand();
            m.CommandText = "CREATE TABLE IF NOT EXISTS BackupMeta (Name TEXT); DELETE FROM BackupMeta; INSERT INTO BackupMeta VALUES ($n)";
            m.Parameters.AddWithValue("$n", databaseName);
            m.ExecuteNonQuery();
        }
        return Task.CompletedTask;
    }

    public Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct)
    {
        try
        {
            using var c = new SqliteConnection($"Data Source={plainFilePath};Mode=ReadOnly;Pooling=False");
            c.Open();
            using var cmd = c.CreateCommand();
            cmd.CommandText = "PRAGMA integrity_check";
            var ok = (string?)cmd.ExecuteScalar() == "ok";
            cmd.CommandText = "SELECT Name FROM BackupMeta";
            var n = cmd.ExecuteScalar() as string ?? "";
            return Task.FromResult(new BackupFileInfo(n, ok, ok ? "ok" : "integrity_check failed"));
        }
        catch (Exception ex) { return Task.FromResult(new BackupFileInfo("", false, ex.Message)); }
    }

    public Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        RestoreCalls++;
        SqliteConnection.ClearAllPools();
        if (FailRestoreTimes > 0)
        {
            FailRestoreTimes--;
            File.WriteAllText(dbPath, "corrupted by a failed restore"); // the live database is left damaged
            throw new IOException("simulated restore failure");
        }
        File.Delete(dbPath);
        File.Copy(plainFilePath, dbPath);
        return Task.CompletedTask;
    }

    public Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct)
    {
        var tmp = plainFilePath + ".testrestore";
        File.Copy(plainFilePath, tmp, true);
        using (var c = new SqliteConnection($"Data Source={tmp};Pooling=False")) { c.Open(); }
        File.Delete(tmp);
        return Task.CompletedTask;
    }

    public Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct)
    {
        try
        {
            using var c = new SqliteConnection($"Data Source={dbPath};Pooling=False");
            c.Open();
            using var cmd = c.CreateCommand();
            cmd.CommandText = "SELECT count(*) FROM TestContent";
            cmd.ExecuteScalar();
            return Task.FromResult((true, "ok"));
        }
        catch (Exception ex) { return Task.FromResult((false, ex.Message)); }
    }
}

/// <summary>The real logical dump/restore code (shared with SQL Server) run against SQLite. Stands in for the live logical engine in tests.</summary>
public sealed class SqliteLogicalEngine(string dbPath, string name) : IDatabaseBackupEngine
{
    public int RestoreCalls { get; private set; }
    private ApplicationDbContext Ctx() => new(new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite($"Data Source={dbPath};Pooling=False").Options);

    public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) => Task.FromResult(name);

    public async Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        SqliteConnection.ClearAllPools();
        Directory.CreateDirectory(Path.GetDirectoryName(plainFilePath)!);
        await using var ctx = Ctx();
        var tables = LogicalDump.DiscoverTables(ctx.Model);
        await using var c = new SqliteConnection($"Data Source={dbPath};Pooling=False");
        await c.OpenAsync(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        await LogicalDump.WriteAsync(c, tx, LogicalDialect.Sqlite, tables, databaseName, plainFilePath, null, ct);
    }

    public async Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct)
    {
        try
        {
            await using var ctx = Ctx();
            var tables = LogicalDump.DiscoverTables(ctx.Model);
            var why = await LogicalDump.CheckCompatibilityAsync(plainFilePath, tables, ct);
            if (why is not null) return new BackupFileInfo("", false, why);
            var ended = false;
            await foreach (var r in LogicalDump.ReadAsync(plainFilePath, ct)) if (r.Kind == "end") ended = true;
            return new BackupFileInfo(name, ended, ended ? "ok" : "no end marker");
        }
        catch (Exception ex) { return new BackupFileInfo("", false, ex.Message); }
    }

    public async Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        RestoreCalls++;
        SqliteConnection.ClearAllPools();
        await using var ctx = Ctx();
        var tables = LogicalDump.DiscoverTables(ctx.Model);
        var why = await LogicalDump.CheckCompatibilityAsync(plainFilePath, tables, ct);
        if (why is not null) throw new InvalidOperationException(why);
        await using var c = new SqliteConnection($"Data Source={dbPath};Pooling=False");
        await LogicalDump.RestoreAsync(c, LogicalDialect.Sqlite, tables, plainFilePath, ct);
    }

    public Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct) => throw new NotSupportedException();

    public Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct) => Task.FromResult((true, "ok"));
}

public sealed class FakeCloud : IBackupCloudStorage
{
    public Dictionary<string, byte[]> Files { get; } = new();
    public bool FailUpload { get; set; }
    public bool IsConfigured => true;

    public Task<CloudUploadResult> UploadAsync(string localPath, string remoteName, string? description, CancellationToken ct)
    {
        if (FailUpload) throw new HttpRequestException("simulated Drive outage");
        var id = "drive-" + Guid.NewGuid().ToString("N")[..8];
        Files[id] = File.ReadAllBytes(localPath);
        return Task.FromResult(new CloudUploadResult(id, Files[id].Length, null));
    }

    public Task DownloadAsync(string fileId, string destinationPath, CancellationToken ct)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(destinationPath)!);
        File.WriteAllBytes(destinationPath, Files[fileId]);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string fileId, CancellationToken ct) { Files.Remove(fileId); return Task.CompletedTask; }
    public Task<bool> ExistsAsync(string fileId, CancellationToken ct) => Task.FromResult(Files.ContainsKey(fileId));
    public Task<(bool Healthy, string Message)> CheckHealthAsync(CancellationToken ct) => Task.FromResult((true, "ok"));
}

public sealed class BackupHarness : IDisposable
{
    public string Dir { get; } = Path.Combine(Path.GetTempPath(), "minierp-bk-" + Guid.NewGuid().ToString("N"));
    public string DbPath => Path.Combine(Dir, "live.db");
    public string KeyBase64 { get; } = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
    public TestClock Clock { get; } = new(new DateTime(2026, 6, 1, 10, 0, 0, DateTimeKind.Utc));
    public SqliteFileBackupEngine Engine { get; }
    public FakeCloud Cloud { get; } = new();
    public BackupOptions Options { get; }
    public BackupMaintenanceState Maintenance { get; } = new();

    public IDatabaseBackupEngine Active { get; }
    public BackupHarness(bool restoreEnabled = true, bool logical = false, bool allowFromFile = true)
    {
        Directory.CreateDirectory(Dir);
        Engine = new SqliteFileBackupEngine(DbPath, "MiniErp_Test");
        Active = logical ? new SqliteLogicalEngine(DbPath, "MiniErp_Test") : Engine;
        Options = new BackupOptions
        {
            LocalRoot = Path.Combine(Dir, "local"), SqlStagingDirectory = Path.Combine(Dir, "staging"), RestoreEnabled = restoreEnabled, AllowFromFileCredentials = allowFromFile,
            EncryptionKeyBase64 = KeyBase64, TestRestoreEveryDays = 7,
        };
        using var db = NewContext();
        db.Database.EnsureCreated();
        db.Database.ExecuteSqlRaw("CREATE TABLE TestContent (Id INTEGER PRIMARY KEY, Note TEXT)");
    }

    public ApplicationDbContext NewContext() =>
        new(new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite($"Data Source={DbPath};Pooling=False").Options);

    public BackupService NewService(ApplicationDbContext db, params string[] roles) => new(db, Active, Cloud, new AesGcmBackupEncryptor(Microsoft.Extensions.Options.Options.Create(Options)),
        Maintenance, Microsoft.Extensions.Options.Options.Create(Options), new TestUser(roles.Length == 0 ? ["Admin"] : roles), Clock, new TestEnv(Dir), NullLogger<BackupService>.Instance);

    public void SetContent(string note)
    {
        using var c = new SqliteConnection($"Data Source={DbPath};Pooling=False");
        c.Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = "DELETE FROM TestContent; INSERT INTO TestContent (Id, Note) VALUES (1, $n)";
        cmd.Parameters.AddWithValue("$n", note);
        cmd.ExecuteNonQuery();
    }

    public string? ReadContent()
    {
        using var c = new SqliteConnection($"Data Source={DbPath};Pooling=False");
        c.Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = "SELECT Note FROM TestContent WHERE Id = 1";
        return cmd.ExecuteScalar() as string;
    }

    public void Dispose()
    {
        SqliteConnection.ClearAllPools();
        try { Directory.Delete(Dir, true); } catch { /* best effort */ }
    }
}
