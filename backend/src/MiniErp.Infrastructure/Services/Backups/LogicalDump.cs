using System.Data;
using System.Data.Common;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.Extensions.Logging;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Table and columns of the EF model. <paramref name="Skip"/> are columns that cannot be inserted (computed, rowversion).</summary>
public sealed record TableDump(string Schema, string Name, IReadOnlyList<string> Columns, IReadOnlySet<string>? Skip = null);

/// <summary>SQL Server needs schema names, identity switches and constraint switches. SQLite (used by the tests) does not.</summary>
public sealed record LogicalDialect(bool SqlServer)
{
    public static readonly LogicalDialect Sql = new(true);
    public static readonly LogicalDialect Sqlite = new(false);
    public string Table(TableDump t) => SqlServer ? $"{Q(t.Schema)}.{Q(t.Name)}" : Q(t.Name);
    public static string Q(string name) => "[" + name.Replace("]", "]]") + "]";
}

/// <summary>
/// Provider-independent read and write of the logical dump (gzip NDJSON: header, table, row, end).
/// Used by <see cref="LogicalBackupEngine"/> on SQL Server and by the SQLite test engine, so the tests exercise the same code.
/// </summary>
public static class LogicalDump
{
    public const string FormatName = "minierp-logical-dump";
    public const int FormatVersion = 1;

    public static List<TableDump> DiscoverTables(IModel model)
    {
        var result = new List<TableDump>();
        foreach (var table in model.GetRelationalModel().Tables)
        {
            var columns = table.Columns.Select(c => c.Name).Distinct().ToList();
            var skip = table.Columns.Where(c => c.IsRowVersion || c.ComputedColumnSql != null).Select(c => c.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
            if (columns.Count > 0) result.Add(new TableDump(table.Schema ?? "dbo", table.Name, columns, skip));
        }
        return result.OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    // ---------------------------------------------------------------- write

    public static async Task<long> WriteAsync(DbConnection connection, DbTransaction tx, LogicalDialect dialect, IReadOnlyList<TableDump> tables,
        string databaseName, string path, ILogger? logger, CancellationToken ct)
    {
        long rows = 0;
        await using var file = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 20, FileOptions.Asynchronous);
        await using var gzip = new GZipStream(file, CompressionLevel.Fastest, leaveOpen: true);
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
            await using var cmd = connection.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = $"SELECT {string.Join(", ", table.Columns.Select(LogicalDialect.Q))} FROM {dialect.Table(table)}";
            cmd.CommandTimeout = 0;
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
                if (rows % 100000 == 0) logger?.LogInformation("Logical backup: {Rows} rows written so far.", rows);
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
        return rows;
    }

    private static void WriteLine(Utf8JsonWriter writer, byte[] newLine, Stream output, Action<Utf8JsonWriter> write)
    {
        writer.Reset();
        write(writer);
        writer.Flush();
        output.Write(newLine);
    }

    private static void WriteValue(Utf8JsonWriter w, DbDataReader r, int i)
    {
        if (r.IsDBNull(i)) { w.WriteNullValue(); return; }
        var value = r.GetValue(i);
        switch (value)
        {
            case string s: w.WriteStringValue(s); return;
            case bool b: w.WriteBooleanValue(b); return;
            case byte or short or int or long: w.WriteNumberValue(System.Convert.ToInt64(value)); return;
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
            default: w.WriteStringValue(System.Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture)); return;
        }
    }

    // ---------------------------------------------------------------- read / compatibility

    public static bool LooksLikeLogicalDump(string path)
    {
        try
        {
            using var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
            return f.ReadByte() == 0x1F && f.ReadByte() == 0x8B;
        }
        catch { return false; }
    }

    /// <summary>
    /// A dump can only be restored into the SAME schema: the same tables and the same columns. Returns a reason when it cannot
    /// (for example the dump was taken before or after a migration), or null when it fits. Nothing is changed by this check.
    /// </summary>
    public static async Task<string?> CheckCompatibilityAsync(string path, IReadOnlyList<TableDump> model, CancellationToken ct)
    {
        var dumped = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        await foreach (var rec in ReadAsync(path, ct))
        {
            if (rec.Kind != "table") continue;
            dumped[rec.Name!] = rec.Columns!.ToHashSet(StringComparer.OrdinalIgnoreCase);
        }
        var live = model.ToDictionary(t => t.Name, t => t.Columns.ToHashSet(StringComparer.OrdinalIgnoreCase), StringComparer.OrdinalIgnoreCase);
        var missingInLive = dumped.Keys.Where(k => !live.ContainsKey(k)).ToList();
        var missingInDump = live.Keys.Where(k => !dumped.ContainsKey(k)).ToList();
        if (missingInLive.Count > 0 || missingInDump.Count > 0)
            return $"The backup was made by a different version of the application (tables only in the file: {Join(missingInLive)}; tables only in this system: {Join(missingInDump)}). Nothing was changed.";
        foreach (var (name, cols) in dumped)
            if (!cols.SetEquals(live[name]))
                return $"The backup was made by a different version of the application (the columns of table {name} differ). Nothing was changed.";
        return null;
    }

    private static string Join(List<string> l) => l.Count == 0 ? "none" : string.Join(", ", l.Take(5)) + (l.Count > 5 ? ", ..." : "");

    public sealed record Rec(string Kind, string? Schema, string? Name, List<string>? Columns, JsonElement Values, long Tables, long Rows);

    public static async IAsyncEnumerable<Rec> ReadAsync(string path, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct)
    {
        await using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 20, FileOptions.Asynchronous);
        await using var gzip = new GZipStream(file, CompressionMode.Decompress);
        using var reader = new StreamReader(gzip, Encoding.UTF8);
        while (await reader.ReadLineAsync(ct) is { } line)
        {
            if (line.Length == 0) continue;
            using var doc = JsonDocument.Parse(line);
            var root = doc.RootElement;
            var kind = root.GetProperty("kind").GetString() ?? "";
            switch (kind)
            {
                case "table":
                    yield return new Rec(kind, root.GetProperty("schema").GetString(), root.GetProperty("name").GetString(),
                        root.GetProperty("columns").EnumerateArray().Select(c => c.GetString()!).ToList(), default, 0, 0);
                    break;
                case "row":
                    yield return new Rec(kind, null, null, null, root.GetProperty("v").Clone(), 0, 0);
                    break;
                case "end":
                    yield return new Rec(kind, null, null, null, default, root.GetProperty("tables").GetInt64(), root.GetProperty("rows").GetInt64());
                    break;
                default:
                    yield return new Rec(kind, null, null, null, default, 0, 0);
                    break;
            }
        }
    }

    // ---------------------------------------------------------------- restore

    /// <summary>
    /// Replaces the content of every table with the dump, in ONE transaction: any failure rolls back and leaves the database as it was.
    /// The caller has already run <see cref="CheckCompatibilityAsync"/>. Foreign keys are switched off while loading and checked at the end.
    /// </summary>
    public static async Task<long> RestoreAsync(DbConnection connection, LogicalDialect dialect, IReadOnlyList<TableDump> model, string path, CancellationToken ct)
    {
        var byName = model.ToDictionary(t => t.Name, StringComparer.OrdinalIgnoreCase);
        if (connection.State != ConnectionState.Open) await connection.OpenAsync(ct);
        if (!dialect.SqlServer) await Exec(connection, null, "PRAGMA foreign_keys = OFF", ct);
        try
        {
            await using var tx = await connection.BeginTransactionAsync(ct);
            try
            {
                if (dialect.SqlServer)
                    foreach (var t in model) await Exec(connection, tx, $"ALTER TABLE {dialect.Table(t)} NOCHECK CONSTRAINT ALL", ct);
                foreach (var t in model) await Exec(connection, tx, $"DELETE FROM {dialect.Table(t)}", ct);

                TableDump? cur = null;
                List<string> insertCols = [];
                List<int> insertIdx = [];
                Type[] types = [];
                DbCommand? insert = null;
                var identityOn = false;
                long rows = 0, expected = -1;

                async Task CloseTable()
                {
                    if (insert is not null) { await insert.DisposeAsync(); insert = null; }
                    if (identityOn && cur is not null) { await Exec(connection, tx, $"SET IDENTITY_INSERT {dialect.Table(cur)} OFF", ct); identityOn = false; }
                }

                await foreach (var rec in ReadAsync(path, ct))
                {
                    if (rec.Kind == "table")
                    {
                        await CloseTable();
                        cur = byName[rec.Name!];
                        var dumpCols = rec.Columns!;
                        insertIdx = [];
                        insertCols = [];
                        for (var i = 0; i < dumpCols.Count; i++)
                            if (cur.Skip is null || !cur.Skip.Contains(dumpCols[i])) { insertIdx.Add(i); insertCols.Add(dumpCols[i]); }
                        types = await ColumnTypesAsync(connection, tx, dialect, cur, insertCols, ct);
                        if (dialect.SqlServer && await HasIdentityAsync(connection, tx, cur, ct))
                        {
                            await Exec(connection, tx, $"SET IDENTITY_INSERT {dialect.Table(cur)} ON", ct);
                            identityOn = true;
                        }
                        insert = connection.CreateCommand();
                        insert.Transaction = tx;
                        insert.CommandText = $"INSERT INTO {dialect.Table(cur)} ({string.Join(", ", insertCols.Select(LogicalDialect.Q))}) VALUES ({string.Join(", ", insertCols.Select((_, i) => "@p" + i))})";
                        for (var i = 0; i < insertCols.Count; i++)
                        {
                            var p = insert.CreateParameter();
                            p.ParameterName = "@p" + i;
                            insert.Parameters.Add(p);
                        }
                    }
                    else if (rec.Kind == "row")
                    {
                        var arr = rec.Values;
                        for (var k = 0; k < insertIdx.Count; k++)
                            insert!.Parameters[k].Value = Convert(arr[insertIdx[k]], types[k]);
                        await insert!.ExecuteNonQueryAsync(ct);
                        rows++;
                    }
                    else if (rec.Kind == "end")
                    {
                        expected = rec.Rows;
                    }
                }
                await CloseTable();
                if (expected < 0) throw new InvalidDataException("The backup has no end marker (it is cut short). Nothing was changed.");
                if (expected != rows) throw new InvalidDataException($"The backup says {expected} rows but holds {rows}. Nothing was changed.");

                if (dialect.SqlServer)
                    foreach (var t in model) await Exec(connection, tx, $"ALTER TABLE {dialect.Table(t)} WITH CHECK CHECK CONSTRAINT ALL", ct);
                else
                {
                    await using var fk = connection.CreateCommand();
                    fk.Transaction = tx;
                    fk.CommandText = "PRAGMA foreign_key_check";
                    await using var r = await fk.ExecuteReaderAsync(ct);
                    if (await r.ReadAsync(ct)) throw new InvalidDataException("The restored data breaks a foreign key. Nothing was changed.");
                }
                await tx.CommitAsync(ct);
                return rows;
            }
            catch
            {
                try { await tx.RollbackAsync(CancellationToken.None); } catch { /* connection may already be gone */ }
                throw;
            }
        }
        finally
        {
            if (!dialect.SqlServer) { try { await Exec(connection, null, "PRAGMA foreign_keys = ON", CancellationToken.None); } catch { } }
        }
    }

    private static async Task Exec(DbConnection c, DbTransaction? tx, string sql, CancellationToken ct)
    {
        await using var cmd = c.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = sql;
        cmd.CommandTimeout = 0;
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task<bool> HasIdentityAsync(DbConnection c, DbTransaction tx, TableDump t, CancellationToken ct)
    {
        await using var cmd = c.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = $"SELECT CAST(OBJECTPROPERTY(OBJECT_ID(N'{(t.Schema + "." + t.Name).Replace("'", "''")}'), 'TableHasIdentity') AS int)";
        return System.Convert.ToInt32(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    private static async Task<Type[]> ColumnTypesAsync(DbConnection c, DbTransaction tx, LogicalDialect d, TableDump t, List<string> cols, CancellationToken ct)
    {
        await using var cmd = c.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = $"SELECT {string.Join(", ", cols.Select(LogicalDialect.Q))} FROM {d.Table(t)} WHERE 1 = 0";
        await using var r = await cmd.ExecuteReaderAsync(CommandBehavior.SchemaOnly, ct);
        var types = new Type[cols.Count];
        for (var i = 0; i < cols.Count; i++) types[i] = r.GetFieldType(i);
        return types;
    }

    /// <summary>Turns a JSON value from the dump back into the CLR type of the destination column.</summary>
    private static object Convert(JsonElement v, Type target)
    {
        if (v.ValueKind == JsonValueKind.Null) return DBNull.Value;
        var inv = System.Globalization.CultureInfo.InvariantCulture;
        if (v.ValueKind == JsonValueKind.Object && v.TryGetProperty("bin", out var bin)) return System.Convert.FromBase64String(bin.GetString() ?? "");
        if (target == typeof(Guid)) return Guid.Parse(v.GetString()!);
        if (target == typeof(DateTime)) return DateTime.Parse(v.GetString()!, inv, System.Globalization.DateTimeStyles.RoundtripKind);
        if (target == typeof(DateTimeOffset)) return DateTimeOffset.Parse(v.GetString()!, inv, System.Globalization.DateTimeStyles.RoundtripKind);
        if (target == typeof(TimeSpan)) return TimeSpan.Parse(v.GetString()!, inv);
        if (target == typeof(bool)) return v.ValueKind == JsonValueKind.Number ? v.GetInt64() != 0 : v.GetBoolean();
        if (target == typeof(byte)) return (byte)v.GetInt64();
        if (target == typeof(short)) return (short)v.GetInt64();
        if (target == typeof(int)) return (int)v.GetInt64();
        if (target == typeof(long)) return v.GetInt64();
        if (target == typeof(decimal)) return v.GetDecimal();
        if (target == typeof(double)) return v.GetDouble();
        if (target == typeof(float)) return (float)v.GetDouble();
        return v.ValueKind switch
        {
            JsonValueKind.String => v.GetString()!,
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            JsonValueKind.Number => v.TryGetInt64(out var l) ? l : v.GetDouble(),
            _ => v.ToString(),
        };
    }
}
