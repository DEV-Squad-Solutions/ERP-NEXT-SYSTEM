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
/// Restore of a logical dump is intentionally not implemented; these backups are for archival
/// and manual recovery. Verify reads the header and walks the whole gzip stream (CRC check).
/// </summary>
public sealed class LogicalBackupEngine(
    IConfiguration configuration,
    ApplicationDbContext db,
    IOptions<BackupOptions> options,
    IHostEnvironment env,
    ILogger<LogicalBackupEngine> logger) : IDatabaseBackupEngine
{
    public const string FormatName = "minierp-logical-dump";
    public const int FormatVersion = 1;

    private string ConnectionString => configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

    /// <summary>The service passes the staging path as the SQL server would see it; this engine writes the file itself, as the API.</summary>
    private string ApiPath(string plainFilePath) =>
        Path.Combine(options.Value.StagingApiPath(env.ContentRootPath), Path.GetFileName(plainFilePath));

    public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) =>
        Task.FromResult(new SqlConnectionStringBuilder(ConnectionString).InitialCatalog);

    public sealed record TableDump(string Schema, string Name, IReadOnlyList<string> Columns);

    /// <summary>
    /// Tables and columns come from the relational model. Reading names off the raw entity types of the runtime
    /// model returns null for every table, which made the first dumps hold no tables at all.
    /// </summary>
    public static List<TableDump> DiscoverTables(DbContext context) => DiscoverTables(context.Model);

    public static List<TableDump> DiscoverTables(IModel model)
    {
        var result = new List<TableDump>();
        foreach (var table in model.GetRelationalModel().Tables)
        {
            var columns = table.Columns.Select(c => c.Name).Distinct().ToList();
            if (columns.Count > 0) result.Add(new TableDump(table.Schema ?? "dbo", table.Name, columns));
        }
        return result.OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private static string QuoteIdent(string name) =>
        "[" + name.Replace("]", "]]" ) + "]";

    public async Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        var path = ApiPath(plainFilePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tables = DiscoverTables(db);
        if (tables.Count == 0) throw new InvalidOperationException("Logical backup found no application tables to dump; refusing to write an empty backup.");
        long rows = 0;

        await using var connection = new SqlConnection(ConnectionString) { ConnectionString = new SqlConnectionStringBuilder(ConnectionString) { Pooling = false, ConnectTimeout = 30 }.ConnectionString };
        await connection.OpenAsync(ct);
        // Serializable read transaction: every table is read as of the same instant.
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        await using (var file = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 20, FileOptions.Asynchronous))
        await using (var gzip = new GZipStream(file, CompressionLevel.Fastest, leaveOpen: true))
        {
            var writer = new Utf8JsonWriter(gzip, new JsonWriterOptions { SkipValidation = true });
            var newLine = "\n"u8.ToArray();
            WriteLine(writer, newLine, gzip, w =>
            {
                w.WriteStartObject();
                w.WriteString("kind", "header");
                w.WriteString("format", FormatName);
                w.WriteNumber("version", FormatVersion);
                w.WriteString("database", databaseName);
                w.WriteString("createdUtc", DateTime.UtcNow.ToString("O"));
                w.WriteNumber("tableCount", tables.Count);
                w.WriteEndObject();
            });

            foreach (var table in tables)
            {
                ct.ThrowIfCancellationRequested();
                WriteLine(writer, newLine, gzip, w =>
                {
                    w.WriteStartObject();
                    w.WriteString("kind", "table");
                    w.WriteString("schema", table.Schema);
                    w.WriteString("name", table.Name);
                    w.WritePropertyName("columns");
                    w.WriteStartArray();
                    foreach (var c in table.Columns) w.WriteStringValue(c);
                    w.WriteEndArray();
                    w.WriteEndObject();
                });

                var sql = $"SELECT {string.Join(", ", table.Columns.Select(QuoteIdent))} FROM {QuoteIdent(table.Schema)}.{QuoteIdent(table.Name)}";
                await using var cmd = new SqlCommand(sql, connection, tx) { CommandTimeout = 0 };
                await using var reader = await cmd.ExecuteReaderAsync(CommandBehavior.SequentialAccess, ct);
                while (await reader.ReadAsync(ct))
                {
                    WriteLine(writer, newLine, gzip, w =>
                    {
                        w.WriteStartObject();
                        w.WriteString("kind", "row");
                        w.WritePropertyName("v");
                        w.WriteStartArray();
                        for (var i = 0; i < table.Columns.Count; i++) WriteValue(w, reader, i);
                        w.WriteEndArray();
                        w.WriteEndObject();
                    });
                    rows++;
                    if (rows % 100000 == 0) logger.LogInformation("Logical backup: {Rows} rows written so far.", rows);
                }
            }

            WriteLine(writer, newLine, gzip, w =>
            {
                w.WriteStartObject();
                w.WriteString("kind", "end");
                w.WriteNumber("tables", tables.Count);
                w.WriteNumber("rows", rows);
                w.WriteEndObject();
            });
            writer.Flush();
        }
        await tx.CommitAsync(ct);
        logger.LogInformation("Logical backup of {Database}: {Tables} tables, {Rows} rows -> {Path}.", databaseName, tables.Count, rows, path);
    }

    private static void WriteLine(Utf8JsonWriter writer, byte[] newLine, Stream output, Action<Utf8JsonWriter> write)
    {
        writer.Reset();
        write(writer);
        writer.Flush();
        output.Write(newLine);
    }

    private static void WriteValue(Utf8JsonWriter w, SqlDataReader r, int i)
    {
        if (r.IsDBNull(i)) { w.WriteNullValue(); return; }
        var value = r.GetValue(i);
        switch (value)
        {
            case string s: w.WriteStringValue(s); return;
            case bool b: w.WriteBooleanValue(b); return;
            case byte or short or int or long: w.WriteNumberValue(Convert.ToInt64(value)); return;
            case decimal m: w.WriteNumberValue(m); return;
            case double d: w.WriteNumberValue(d); return;
            case float f: w.WriteNumberValue(f); return;
            case DateTime dt: w.WriteStringValue(dt.ToString("O")); return;
            case DateTimeOffset dto: w.WriteStringValue(dto.ToString("O")); return;
            case Guid g: w.WriteStringValue(g); return;
            case TimeSpan ts: w.WriteStringValue(ts.ToString("c")); return;
            case byte[] bytes:
                w.WriteStartObject();
                w.WriteBase64String("bin", bytes);
                w.WriteEndObject();
                return;
            default: w.WriteStringValue(Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture)); return;
        }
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
            return new BackupFileInfo(database, true, $"{rows} rows");
        }
        catch (Exception ex) when (ex is InvalidDataException or JsonException or IOException)
        {
            return new BackupFileInfo("", false, ex.Message);
        }
    }

    private static NotSupportedException RestoreNotSupported() =>
        new("Logical backups cannot be restored by the application. Restore is disabled for this backup kind.");

    public Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct) => throw RestoreNotSupported();
    public Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct) => throw RestoreNotSupported();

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
    public Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct) => Inner.VerifyAsync(plainFilePath, ct);
    public Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct) => Inner.RestoreAsync(databaseName, plainFilePath, ct);
    public Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct) => Inner.TestRestoreAsync(sourceDatabaseName, plainFilePath, ct);
    public Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct) => Inner.HealthCheckAsync(databaseName, ct);
}
