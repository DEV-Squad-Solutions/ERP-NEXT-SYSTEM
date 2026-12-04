-- Row count and content checksum for every user table.
-- Run through restore-verify.ps1; safe to run by hand in SSMS too.
-- Output columns: schema_name, table_name, row_count, checksum

SET NOCOUNT ON;

IF OBJECT_ID('tempdb..#snapshot') IS NOT NULL DROP TABLE #snapshot;

CREATE TABLE #snapshot
(
    schema_name SYSNAME NOT NULL,
    table_name  SYSNAME NOT NULL,
    row_count   BIGINT  NOT NULL,
    checksum    BIGINT  NULL
);

DECLARE @sql NVARCHAR(MAX) = N'';

SELECT @sql = STRING_AGG(
    CAST(
        N'INSERT INTO #snapshot (schema_name, table_name, row_count, checksum)
          SELECT ' + QUOTENAME(s.name, '''') + N', ' + QUOTENAME(t.name, '''') + N',
                 COUNT_BIG(*),
                 ISNULL(CHECKSUM_AGG(BINARY_CHECKSUM(*)), 0)
          FROM ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N';'
    AS NVARCHAR(MAX)),
    CHAR(10))
FROM sys.tables t
JOIN sys.schemas s ON s.schema_id = t.schema_id
WHERE t.is_ms_shipped = 0;

EXEC sp_executesql @sql;

SELECT schema_name, table_name, row_count, checksum
FROM #snapshot
ORDER BY schema_name, table_name;
