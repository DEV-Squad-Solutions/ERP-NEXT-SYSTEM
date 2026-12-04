namespace MiniErp.Application.Features.Setup;

/// <summary>One table and how many rows the import put in it.</summary>
public sealed record SetupImportTable(string Table, long Rows);

/// <summary>
/// What a first-run import from a backup file produced. Shown to the operator
/// before the installation continues.
/// </summary>
public sealed record SetupImportResponse(
    IReadOnlyList<SetupImportTable> Tables,
    long TotalRows);
