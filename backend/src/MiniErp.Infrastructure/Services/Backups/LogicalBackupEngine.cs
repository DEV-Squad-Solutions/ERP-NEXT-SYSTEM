using System.Data;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>
/// App-level logical backup: the application reads every EF-mapped table itself inside one
/// serializable transaction (a consistent point-in-time snapshot) and streams the rows as
/// gzip-compressed NDJSON to a local plain file, which the backup service then encrypts.
/// For hosts (e.g. free shared hosting) where the SQL Server BACKUP command is not allowed or
/// the SQL machine's disk is unreachable. The dump covers application tables only; framework
/// tables that are not in the EF model (Hangfire) hold transient job state and are not needed.
/// Streaming both directions keeps memory flat even for a ~1 GB database.
/// Restore replaces every table from the dump in one transaction (see LogicalDump.RestoreAsync). Verify reads the header and walks the whole gzip stream (CRC check).
/// </summary>
public sealed class LogicalBackupEngine(
    IConfiguration configuration,
    ApplicationDbContext db,
    IOptions<BackupOptions> options,
    IHostEnvironment env,
    ILogger<LogicalBackupEngine> logger) : IDatabaseBackupEngine
{
    public const string FormatName = LogicalDump.FormatName;
    public const int FormatVersion = LogicalDump.FormatVersion;

    private string ConnectionString => configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

    /// <summary>The service passes the staging path as the SQL server would see it; this engine writes the file itself, as the API.</summary>
    private string ApiPath(string plainFilePath) =>
        Path.Combine(options.Value.StagingApiPath(env.ContentRootPath), Path.GetFileName(plainFilePath));

    public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) =>
        Task.FromResult(new SqlConnectionStringBuilder(ConnectionString).InitialCatalog);

    public bool IsLogicalFile(string plainFilePath) =>
        LogicalDump.LooksLikeLogicalDump(plainFilePath) || LogicalDump.LooksLikeLogicalDump(ApiPath(plainFilePath));

    /// <summary>
    /// Tables and columns come from the relational model. Reading names off the raw entity types of the runtime
    /// model returns null for every table, which made the first dumps hold no tables at all.
    /// </summary>
    public static List<TableDump> DiscoverTables(DbContext context) => DiscoverTables(context.Model);

    public static List<TableDump> DiscoverTables(IModel model) => LogicalDump.DiscoverTables(model);

    private static string QuoteIdent(string name) =>
        "[" + name.Replace("]", "]]" ) + "]";

    public async Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        var path = ApiPath(plainFilePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tables = DiscoverTables(db);
        if (tables.Count == 0) throw new InvalidOperationException("Logical backup found no application tables to dump; refusing to write an empty backup.");
        await using var connection = new SqlConnection(new SqlConnectionStringBuilder(ConnectionString) { Pooling = false, ConnectTimeout = 30 }.ConnectionString);
        await connection.OpenAsync(ct);
        // Serializable read transaction: every table is read as of the same instant.
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var rows = await LogicalDump.WriteAsync(connection, tx, LogicalDialect.Sql, tables, databaseName, path, logger, ct);
        await tx.CommitAsync(ct);
        logger.LogInformation("Logical backup of {Database}: {Tables} tables, {Rows} rows -> {Path}.", databaseName, tables.Count, rows, path);
    }

    public async Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct)
    {
        var path = File.Exists(plainFilePath) ? plainFilePath : ApiPath(plainFilePath);
        if (!File.Exists(path)) return new BackupFileInfo("", false, "الملف غير موجود على قرص التطبيق.");
        try
        {
            string? database = null;
            string? format = null;
            long rows = 0;
            var sawEnd = false;
            await using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 20, FileOptions.Asynchronous);
            await using var gzip = new GZipStream(file, CompressionMode.Decompress);
            using var reader = new StreamReader(gzip, Encoding.UTF8);
            while (await reader.ReadLineAsync(ct) is { } line)
            {
                if (line.Length == 0) continue;
                using var doc = JsonDocument.Parse(line);
                var kind = doc.RootElement.GetProperty("kind").GetString();
                if (kind == "header")
                {
                    if (doc.RootElement.TryGetProperty("tableCount", out var tc) && tc.GetInt32() == 0)
                        return new BackupFileInfo("", false, "النسخة لا تحتوي على أي جدول (نسخة فارغة).");
                    format = doc.RootElement.GetProperty("format").GetString();
                    database = doc.RootElement.GetProperty("database").GetString();
                }
                else if (kind == "row") rows++;
                else if (kind == "end") sawEnd = true;
            }
            if (format != FormatName || database is null)
                return new BackupFileInfo("", false, "ترويسة الملف غير صحيحة أو ليست نسخة منطقية.");
            if (!sawEnd)
                return new BackupFileInfo(database, false, "نهاية الملف غير مكتملة؛ النسخة مقطوعة.");
            var why = await LogicalDump.CheckCompatibilityAsync(path, DiscoverTables(db), ct);
            if (why is not null) return new BackupFileInfo(database, false, why);
            return new BackupFileInfo(database, true, $"{rows} rows");
        }
        catch (Exception ex) when (ex is InvalidDataException or JsonException or IOException)
        {
            return new BackupFileInfo("", false, ex.Message);
        }
    }

    /// <summary>
    /// Replaces every table with the dump in ONE transaction (any failure leaves the database untouched). The backup service has already
    /// verified the file and its schema fit, taken the safety backup and switched on maintenance mode.
    /// </summary>
    public async Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        var path = File.Exists(plainFilePath) ? plainFilePath : ApiPath(plainFilePath);
        var tables = DiscoverTables(db);
        var why = await LogicalDump.CheckCompatibilityAsync(path, tables, ct);
        if (why is not null) throw new InvalidOperationException(why);
        await using var connection = new SqlConnection(new SqlConnectionStringBuilder(ConnectionString) { Pooling = false, ConnectTimeout = 30 }.ConnectionString);
        var rows = await LogicalDump.RestoreAsync(connection, LogicalDialect.Sql, tables, path, ct);
        logger.LogInformation("Logical restore of {Database}: {Tables} tables, {Rows} rows.", databaseName, tables.Count, rows);
    }

    public Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct) =>
        throw new NotSupportedException("A test restore into a scratch database is only available for native SQL backups.");

    public async Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct)
    {
        try
        {
            await using var connection = new SqlConnection(new SqlConnectionStringBuilder(ConnectionString) { Pooling = false, ConnectTimeout = 15 }.ConnectionString);
            await connection.OpenAsync(ct);
            return (true, "Database is reachable.");
        }
        catch (Exception ex)
        {
            return (false, ex.Message);
        }
    }
}

/// <summary>Routes each backup operation to the native SQL engine or the logical engine, per the saved settings.</summary>
public sealed class BackupEngineRouter(
    ApplicationDbContext db,
    SqlServerBackupEngine sql,
    LogicalBackupEngine logical) : IDatabaseBackupEngine
{
    private IDatabaseBackupEngine? _inner;

    private IDatabaseBackupEngine Inner => _inner ??= Resolve();

    private IDatabaseBackupEngine Resolve()
    {
        var mode = db.BackupSettings.AsNoTracking().Where(x => x.Id == 1).Select(x => (BackupMode?)x.Mode).FirstOrDefault() ?? BackupMode.NativeSql;
        return mode == BackupMode.Logical ? logical : sql;
    }

    public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) => Inner.GetCurrentDatabaseNameAsync(ct);
    public BackupMode? FallbackMode { get; private set; }
    public string? FallbackReason { get; private set; }

    /// <summary>
    /// Native BACKUP is refused on shared hosts (permission denied, or the SQL machine's disk is not reachable).
    /// When the configured mode is native and it fails, the same backup is taken with the app-level logical engine
    /// instead of failing. The reason is kept so the history row can show it. Verification then uses the logical engine.
    /// </summary>
    public async Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        if (!ReferenceEquals(Inner, sql)) { await Inner.BackupAsync(databaseName, plainFilePath, ct); return; }
        try { await sql.BackupAsync(databaseName, plainFilePath, ct); }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            FallbackMode = BackupMode.Logical;
            FallbackReason = $"{ex.GetType().Name}: {ex.Message}";
            _inner = logical;
            await logical.BackupAsync(databaseName, plainFilePath, ct);
        }
    }
    /// <summary>The file decides which engine reads it (a logical dump is gzip), whatever the current mode is: the safety backup or an uploaded file may be of the other kind.</summary>
    private IDatabaseBackupEngine ForFile(string plainFilePath) => logical.IsLogicalFile(plainFilePath) ? logical : Inner;
    public Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct) => ForFile(plainFilePath).VerifyAsync(plainFilePath, ct);
    public Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct) => ForFile(plainFilePath).RestoreAsync(databaseName, plainFilePath, ct);
    public Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct) => Inner.TestRestoreAsync(sourceDatabaseName, plainFilePath, ct);
    public Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct) => Inner.HealthCheckAsync(databaseName, ct);
}
