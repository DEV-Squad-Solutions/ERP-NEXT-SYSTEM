using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Setup;

/// <summary>
/// Gate for the first-run import (taking the data from a backup file instead of
/// starting empty).
///
/// Two independent conditions, both required:
/// 1. The installation must explicitly allow it (Setup:AllowFirstRunImport).
///    Hosted/live deployments never allow it, whatever ordinary restore is set
///    to later: the import is a first-run tool, not a restore path.
/// 2. The target database must be blank. "No admin" is not enough - a partially
///    initialised database, an imported row set or a deleted admin all hold real
///    business data. The check runs at the moment of the import, inside a
///    serializable transaction, and refuses on any business row.
///
/// Because the check refuses as soon as the import has put rows in the
/// database, the import can only ever succeed once.
/// </summary>
public interface ISetupImportGuard : IScopedService
{
    Task<Result> EnsureAllowedAsync(CancellationToken cancellationToken = default);
}

public sealed class SetupImportGuard(
    ApplicationDbContext dbContext,
    IConfiguration configuration)
    : ISetupImportGuard
{
    public const string AllowSetting = "Setup:AllowFirstRunImport";

    /// <summary>
    /// Tables that only hold rows once the system has been used. Company
    /// settings, accounting mappings and the backup tables are left out on
    /// purpose: a fresh install writes some of those itself.
    /// </summary>
    private (string Table, Func<Task<long>> Count)[] BusinessTables() =>
    [
        ("Users", () => dbContext.Users.LongCountAsync()),
        ("Companies", () => dbContext.Companies.LongCountAsync()),
        ("BusinessPartners", () => dbContext.BusinessPartners.LongCountAsync()),
        ("Items", () => dbContext.Items.LongCountAsync()),
        ("Invoices", () => dbContext.Invoices.LongCountAsync()),
        ("ItemMovements", () => dbContext.ItemMovements.LongCountAsync()),
        ("JournalEntries", () => dbContext.JournalEntries.LongCountAsync()),
        ("CashVouchers", () => dbContext.CashVouchers.LongCountAsync()),
        ("Accounts", () => dbContext.Accounts.LongCountAsync()),
        ("FiscalYears", () => dbContext.FiscalYears.LongCountAsync()),
        ("Stores", () => dbContext.Stores.LongCountAsync()),
    ];

    public async Task<Result> EnsureAllowedAsync(CancellationToken cancellationToken = default)
    {
        if (!configuration.GetValue<bool>(AllowSetting))
        {
            return Result.Failure(SetupImportErrors.Disabled());
        }

        if (SetupTokenPolicy.IsProduction(configuration))
        {
            return Result.Failure(SetupImportErrors.DisabledOnHosted());
        }

        // Serializable so nothing can write a business row between the count and
        // the import starting; the transaction is closed again right after the
        // decision, before the restore takes the database for itself.
        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        var found = new List<string>();
        foreach (var (table, count) in BusinessTables())
        {
            if (await count() > 0)
            {
                found.Add(table);
            }
        }

        if (found.Count > 0)
        {
            await transaction.RollbackAsync(cancellationToken);
            return Result.Failure(SetupImportErrors.TargetNotEmpty(found));
        }

        await transaction.CommitAsync(cancellationToken);
        return Result.Success();
    }
}

public static class SetupImportErrors
{
    public static Error Disabled() =>
        Error.Forbidden(
            "Setup.ImportDisabled",
            "الاستيراد من نسخة احتياطية عند أول تشغيل غير مُفعّل على هذا التنصيب. فعّل Setup:AllowFirstRunImport لتشغيله على جهازك، أو استخدم التنصيب العادي.");

    public static Error DisabledOnHosted() =>
        Error.Forbidden(
            "Setup.ImportDisabledOnHosted",
            "الاستيراد من نسخة احتياطية عند أول تشغيل غير متاح على بيئة الإنتاج أو الاستضافة. استخدم التنصيب العادي لإنشاء أول مدير، ثم الاستعادة العادية إن كانت مفعّلة.");

    public static Error TargetNotEmpty(IReadOnlyCollection<string> tables) =>
        Error.Conflict(
            "Setup.TargetNotEmpty",
            $"قاعدة البيانات المستهدفة فيها بيانات بالفعل ({string.Join(", ", tables)}). الاستيراد من نسخة احتياطية متاح فقط على قاعدة بيانات فاضية تمامًا.");

    public static Error InvalidToken() =>
        Error.Forbidden(
            "Setup.InvalidToken",
            "رمز التنصيب غير صحيح أو غير مُرسل.");
}
