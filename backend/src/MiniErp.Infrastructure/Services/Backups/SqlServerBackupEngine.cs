using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MiniErp.Application.Features.Backups;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>
/// SQL Server implementation. It needs a login that can BACKUP/RESTORE the application database and
/// ALTER it (db_owner on the database plus dbcreator, or sysadmin), and the SQL Server service
/// account needs read/write access to Backup:SqlStagingDirectory. Written for SQL Server 2019+ (Express is fine:
/// no compression option is used). NOT exercised against a real SQL Server in the development sandbox.
/// </summary>
public sealed class SqlServerBackupEngine(IConfiguration configuration, ILogger<SqlServerBackupEngine> logger) : IDatabaseBackupEngine
{
    private string ConnectionString => configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("Connection string 'DefaultConnection' was not found.");

    private SqlConnection Open(string? database = null)
    {
        var b = new SqlConnectionStringBuilder(ConnectionString);
        if (database is not null) b.InitialCatalog = database;
        b.Pooling = false;
        b.ConnectTimeout = 30;
        return new SqlConnection(b.ConnectionString);
    }

    public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) =>
        Task.FromResult(new SqlConnectionStringBuilder(ConnectionString).InitialCatalog);

    public static string Quote(string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 128 || name.Any(c => char.IsControl(c) || c == '\0'))
            throw new ArgumentException("Invalid database name.", nameof(name));
        return "[" + name.Replace("]", "]]") + "]";
    }

    public async Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        await using var c = Open("master");
        await c.OpenAsync(ct);
        // COPY_ONLY: does not disturb any differential chain a DBA may run. CHECKSUM: page checksums are verified.
        await using var cmd = new SqlCommand($"BACKUP DATABASE {Quote(databaseName)} TO DISK = @p WITH COPY_ONLY, CHECKSUM, INIT, FORMAT, STATS = 10", c) { CommandTimeout = 0 };
        cmd.Parameters.AddWithValue("@p", plainFilePath);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct)
    {
        await using var c = Open("master");
        await c.OpenAsync(ct);
        string? dbName = null;
        try
        {
            await using (var header = new SqlCommand("RESTORE HEADERONLY FROM DISK = @p", c) { CommandTimeout = 300 })
            {
                header.Parameters.AddWithValue("@p", plainFilePath);
                await using var r = await header.ExecuteReaderAsync(ct);
                if (await r.ReadAsync(ct)) dbName = r["DatabaseName"] as string;
            }
            await using var verify = new SqlCommand("RESTORE VERIFYONLY FROM DISK = @p WITH CHECKSUM", c) { CommandTimeout = 0 };
            verify.Parameters.AddWithValue("@p", plainFilePath);
            await verify.ExecuteNonQueryAsync(ct);
            return new BackupFileInfo(dbName ?? string.Empty, true, "RESTORE VERIFYONLY with CHECKSUM passed (readability check, not a guarantee of full correctness).");
        }
        catch (SqlException ex)
        {
            return new BackupFileInfo(dbName ?? string.Empty, false, ex.Message);
        }
    }

    public async Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct)
    {
        var q = Quote(databaseName);
        await using var c = Open("master");
        await c.OpenAsync(ct);
        var singleUser = false;
        // A file made on another server has other physical file paths. Map each file in the backup to the matching
        // file (same type, same order) of the database being replaced. Done BEFORE anything changes; refuses on a mismatch.
        var moves = await BuildMovesAsync(c, databaseName, plainFilePath, ct);
        try
        {
            await Exec(c, $"ALTER DATABASE {q} SET SINGLE_USER WITH ROLLBACK IMMEDIATE", null, ct);
            singleUser = true;
            await Exec(c, $"RESTORE DATABASE {q} FROM DISK = @p WITH REPLACE, CHECKSUM, RECOVERY{moves}", plainFilePath, ct);
            singleUser = false;
            await Exec(c, $"ALTER DATABASE {q} SET MULTI_USER", null, ct);
        }
        catch
        {
            if (singleUser)
            {
                try { await Exec(c, $"ALTER DATABASE {q} SET MULTI_USER", null, CancellationToken.None); }
                catch (Exception ex) { logger.LogError(ex, "Could not return {Database} to MULTI_USER after a failed restore.", databaseName); }
            }
            throw;
        }
        finally
        {
            SqlConnection.ClearAllPools();
        }
    }

    public async Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct)
    {
        var testName = $"{sourceDatabaseName}_restoretest_{Guid.NewGuid():N}"[..Math.Min(128, sourceDatabaseName.Length + 24)];
        var q = Quote(testName);
        await using var c = Open("master");
        await c.OpenAsync(ct);
        try
        {
            string dataPath, logPath;
            await using (var p = new SqlCommand("SELECT CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS nvarchar(512)), CAST(SERVERPROPERTY('InstanceDefaultLogPath') AS nvarchar(512))", c))
            await using (var r = await p.ExecuteReaderAsync(ct))
            {
                await r.ReadAsync(ct);
                dataPath = r.GetString(0);
                logPath = r.GetString(1);
            }
            var moves = new List<string>();
            await using (var f = new SqlCommand("RESTORE FILELISTONLY FROM DISK = @p", c) { CommandTimeout = 300 })
            {
                f.Parameters.AddWithValue("@p", plainFilePath);
                await using var r = await f.ExecuteReaderAsync(ct);
                var i = 0;
                while (await r.ReadAsync(ct))
                {
                    var logical = (string)r["LogicalName"];
                    var type = (string)r["Type"];
                    var ext = type == "L" ? ".ldf" : ".mdf";
                    var dir = type == "L" ? logPath : dataPath;
                    moves.Add($"MOVE N'{logical.Replace("'", "''")}' TO N'{Path.Combine(dir, $"{testName}_{i++}{ext}").Replace("'", "''")}'");
                }
            }
            await Exec(c, $"RESTORE DATABASE {q} FROM DISK = @p WITH CHECKSUM, RECOVERY, {string.Join(", ", moves)}", plainFilePath, ct);
            await Exec(c, $"DBCC CHECKDB({q}) WITH PHYSICAL_ONLY, NO_INFOMSGS", null, ct);
        }
        finally
        {
            try
            {
                await Exec(c, $"IF DB_ID(N'{testName.Replace("'", "''")}') IS NOT NULL BEGIN ALTER DATABASE {q} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE {q}; END", null, CancellationToken.None);
            }
            catch (Exception ex) { logger.LogWarning(ex, "Could not drop the test-restore database {Database}.", testName); }
        }
    }

    public async Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct)
    {
        try
        {
            await using var c = Open("master");
            await c.OpenAsync(ct);
            await using var cmd = new SqlCommand("SELECT state_desc, user_access_desc FROM sys.databases WHERE name = @n", c);
            cmd.Parameters.AddWithValue("@n", databaseName);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            if (!await r.ReadAsync(ct)) return (false, "Database not found after restore.");
            var state = r.GetString(0);
            var access = r.GetString(1);
            await r.CloseAsync();
            if (state != "ONLINE") return (false, $"Database state is {state}.");
            if (access != "MULTI_USER") return (false, $"Database access mode is {access}.");
            await using var app = Open(databaseName);
            await app.OpenAsync(ct);
            await using var t = new SqlCommand("SELECT COUNT(*) FROM sys.tables", app);
            var tables = Convert.ToInt32(await t.ExecuteScalarAsync(ct));
            if (tables == 0) return (false, "Database has no tables.");
            await using var m = new SqlCommand("SELECT COUNT(*) FROM [__EFMigrationsHistory]", app);
            var migrations = Convert.ToInt32(await m.ExecuteScalarAsync(ct));
            return migrations > 0 ? (true, $"ONLINE, {tables} tables, {migrations} migrations.") : (false, "Migration history is empty.");
        }
        catch (Exception ex)
        {
            return (false, ex.Message);
        }
        finally
        {
            SqlConnection.ClearAllPools();
        }
    }

    private static async Task<string> BuildMovesAsync(SqlConnection c, string databaseName, string plainFilePath, CancellationToken ct)
    {
        var target = new List<(string Type, string Path)>();
        await using (var t = new SqlCommand("SELECT type, physical_name FROM sys.master_files WHERE database_id = DB_ID(@n) ORDER BY file_id", c))
        {
            t.Parameters.AddWithValue("@n", databaseName);
            await using var r = await t.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct)) target.Add((Convert.ToInt32(r[0]) == 1 ? "L" : "D", r.GetString(1)));
        }
        var source = new List<(string Logical, string Type)>();
        await using (var f = new SqlCommand("RESTORE FILELISTONLY FROM DISK = @p", c) { CommandTimeout = 300 })
        {
            f.Parameters.AddWithValue("@p", plainFilePath);
            await using var r = await f.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                var type = (string)r["Type"];
                if (type is "D" or "L") source.Add(((string)r["LogicalName"], type));
            }
        }
        var moves = new List<string>();
        foreach (var type in new[] { "D", "L" })
        {
            var s = source.Where(x => x.Type == type).ToList();
            var d = target.Where(x => x.Type == type).ToList();
            if (s.Count != d.Count)
                throw new InvalidOperationException($"The backup has {s.Count} {(type == "D" ? "data" : "log")} file(s) but this database has {d.Count}. Nothing was changed.");
            for (var i = 0; i < s.Count; i++)
                moves.Add($"MOVE N'{s[i].Logical.Replace("'", "''")}' TO N'{d[i].Path.Replace("'", "''")}'");
        }
        return moves.Count == 0 ? "" : ", " + string.Join(", ", moves);
    }

    private static async Task Exec(SqlConnection c, string sql, string? path, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(sql, c) { CommandTimeout = 0 };
        if (path is not null) cmd.Parameters.AddWithValue("@p", path);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
