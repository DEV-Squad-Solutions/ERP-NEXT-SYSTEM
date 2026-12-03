namespace MiniErp.Application.Features.FiscalYears;

/// <summary>
/// What the delete dialog shows before a year is hidden. Delete is soft: nothing is erased,
/// the year only leaves the lists and pickers, and it can be restored.
/// </summary>
public sealed record FiscalYearDeleteReviewResponse(
    int FiscalYearId,
    string Name,
    bool IsCurrent,
    bool IsClosed,
    int JournalCount,
    int InvoiceCount,
    int VoucherCount,
    int FinancialStatementLineCount,
    bool HasData,
    /// <summary>Opening balances recorded in later years, most likely carried forward from this one.</summary>
    bool LaterYearOpeningBalancesExist,
    /// <summary>A backup completed successfully in the last 7 days.</summary>
    bool RecentBackupExists,
    bool CanDelete,
    /// <summary>"Current" or "Closed" when delete is refused; null otherwise.</summary>
    string? BlockReason);
