using System.Data;
using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Options;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Companies;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Domain.Entities.Companies;
using MiniErp.Infrastructure.Identity;
using MiniErp.Infrastructure.Persistence;
using static MiniErp.Application.Features.Companies.CompanyErrors;

namespace MiniErp.Infrastructure.Services.Companies;

/// <summary>
/// Permanent delete of one company and every row it owns. Tables are found from the EF model:
/// any table with a CompanyId column, plus child tables that have a required foreign key to one of
/// those tables. Users are never deleted: only their link to this company is removed.
/// </summary>
public sealed class CompanyDeletionService(
    ApplicationDbContext dbContext,
    ICurrentUserService currentUser,
    ICurrentCompanyContext currentCompany,
    IOptions<CompanyDeletionOptions> options,
    TimeProvider timeProvider)
    : ICompanyDeletionService, IScopedService
{
    private sealed record OwnedTable(
        string Name,
        string Delimited,
        string Filter,
        IEntityType Entity);

    public async Task<Result<CompanyDeletionPreviewResponse>> PreviewAsync(
        int companyId,
        CancellationToken cancellationToken = default)
    {
        var company = await dbContext.Companies.AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(NotFound(companyId));
        }

        return Result<CompanyDeletionPreviewResponse>.Success(
            await BuildPreviewAsync(company, cancellationToken));
    }

    public async Task<Result<CompanyDeletionPreviewResponse>> DeleteAsync(
        int companyId,
        DeleteCompanyRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!options.Value.Enabled)
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(Error.Forbidden(
                "Companies.DeletionDisabled",
                "حذف الشركة نهائيًا غير مفعّل على هذا الخادم."));
        }

        var roles = currentUser.GetRoles();
        if (!roles.Contains("Admin", StringComparer.OrdinalIgnoreCase))
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(Error.Forbidden(
                "Companies.DeletionForbidden",
                "حذف الشركة متاح للمدير فقط."));
        }

        var company = await dbContext.Companies.AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(NotFound(companyId));
        }

        if (!string.Equals(request.ConfirmName?.Trim(), company.Name.Trim(), StringComparison.Ordinal))
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(Error.Validation(
                "Companies.DeletionConfirmationMismatch",
                "اكتب اسم الشركة تمامًا كما هو لتأكيد الحذف.",
                nameof(DeleteCompanyRequest.ConfirmName)));
        }

        if (currentCompany.CompanyId == companyId)
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(Error.Validation(
                "Companies.DeletionCurrentCompany",
                "لا يمكن حذف الشركة التي أنت داخلها الآن. بدّل إلى شركة أخرى أولًا."));
        }

        if (!await dbContext.Companies.AnyAsync(c => c.Id != companyId, cancellationToken))
        {
            return Result<CompanyDeletionPreviewResponse>.Failure(Error.Validation(
                "Companies.DeletionLastCompany",
                "لا يمكن حذف آخر شركة في النظام."));
        }

        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        var preview = await BuildPreviewAsync(company, cancellationToken);
        var tables = GetOwnedTablesInDeleteOrder(companyId);
        foreach (var table in tables)
        {
            try
            {
                // Self-referencing rows (for example parent accounts): detach them first so the
                // delete never depends on row order, whatever the provider does with the constraint.
                foreach (var selfKey in table.Entity.GetForeignKeys().Where(fk =>
                             fk.PrincipalEntityType == table.Entity && !fk.IsRequired))
                {
                    var nullable = selfKey.Properties.Where(p => p.IsNullable).ToList();
                    if (nullable.Count == 0)
                    {
                        continue;
                    }

                    var assignments = string.Join(", ", nullable.Select(p => $"{Quote(p.GetColumnName())} = NULL"));
                    await dbContext.Database.ExecuteSqlRawAsync(
                        $"UPDATE {table.Delimited} SET {assignments} WHERE {table.Filter}",
                        cancellationToken);
                }

                await dbContext.Database.ExecuteSqlRawAsync(
                    $"DELETE FROM {table.Delimited} WHERE {table.Filter}",
                    cancellationToken);
            }
            catch (DbException exception)
            {
                throw new InvalidOperationException(
                    $"Deleting company rows from {table.Name} failed: {exception.Message}",
                    exception);
            }
        }

        var companyTable = Delimit(dbContext.Model.FindEntityType(typeof(Company))!);
        await dbContext.Database.ExecuteSqlRawAsync(
            $"DELETE FROM {companyTable} WHERE {Quote("Id")} = {companyId}",
            cancellationToken);

        var summary = string.Join(", ", preview.Tables.Select(t => $"{t.Table}={t.Rows}"));
        var userId = currentUser.GetUserId();
        dbContext.BackupAuditEntries.Add(new BackupAuditEntry
        {
            OccurredOnUtc = timeProvider.GetUtcNow().UtcDateTime,
            UserName = userId.IsSuccess ? userId.Value.ToString() : "system",
            Action = "CompanyDeleted",
            Details = Truncate($"company={company.Id} '{company.Name}', rows={preview.TotalRows}, {summary}", 2000),
        });
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Result<CompanyDeletionPreviewResponse>.Success(preview);
    }

    private async Task<CompanyDeletionPreviewResponse> BuildPreviewAsync(
        Company company,
        CancellationToken cancellationToken)
    {
        var tables = new List<CompanyDeletionTableCount>();
        foreach (var table in GetOwnedTablesInDeleteOrder(company.Id))
        {
            var count = await dbContext.Database
                .SqlQueryRaw<int>($"SELECT COUNT(*) AS Value FROM {table.Delimited} WHERE {table.Filter}")
                .SingleAsync(cancellationToken);
            if (count > 0)
            {
                tables.Add(new CompanyDeletionTableCount(table.Name, count));
            }
        }

        var links = await dbContext.UserCompanies.AsNoTracking()
            .Where(uc => uc.CompanyId == company.Id)
            .Select(uc => uc.UserId)
            .ToListAsync(cancellationToken);
        var users = new List<CompanyDeletionUser>();
        foreach (var userId in links)
        {
            var other = await dbContext.UserCompanies.AsNoTracking()
                .CountAsync(uc => uc.UserId == userId && uc.CompanyId != company.Id, cancellationToken);
            var name = await dbContext.Users.AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => u.UserName)
                .FirstOrDefaultAsync(cancellationToken) ?? userId.ToString();
            users.Add(new CompanyDeletionUser(userId, name, other, other == 0));
        }

        return new CompanyDeletionPreviewResponse(
            company.Id,
            company.Name,
            options.Value.Enabled,
            currentCompany.CompanyId == company.Id,
            !await dbContext.Companies.AsNoTracking().AnyAsync(c => c.Id != company.Id, cancellationToken),
            tables.Sum(t => t.Rows) + 1,
            tables,
            users,
            "الحذف نهائي ولا يمكن التراجع عنه. المستخدمون لا يُحذفون، فقط ارتباطهم بهذه الشركة.");
    }

    private List<OwnedTable> GetOwnedTablesInDeleteOrder(int companyId)
    {
        var model = dbContext.Model;
        var companyEntity = model.FindEntityType(typeof(Company))!;
        var byTable = new Dictionary<string, IEntityType>(StringComparer.OrdinalIgnoreCase);
        foreach (var entity in model.GetEntityTypes())
        {
            if (entity.GetTableName() is not { } name || entity.IsOwned() || entity == companyEntity ||
                IsIdentityEntity(entity))
            {
                continue;
            }

            byTable.TryAdd(Key(entity), entity);
        }

        var filters = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var (key, entity) in byTable)
        {
            if (entity.FindProperty("CompanyId") is { } prop && prop.GetColumnName() is { } col)
            {
                filters[key] = $"{Quote(col)} = {companyId}";
            }
        }

        // Child tables with a required single-column FK to an owned table.
        var changed = true;
        while (changed)
        {
            changed = false;
            foreach (var (key, entity) in byTable)
            {
                if (filters.ContainsKey(key))
                {
                    continue;
                }

                foreach (var fk in entity.GetForeignKeys())
                {
                    var principalKey = Key(fk.PrincipalEntityType);
                    if (!fk.IsRequired || fk.Properties.Count != 1 || fk.PrincipalKey.Properties.Count != 1 ||
                        !filters.TryGetValue(principalKey, out var parentFilter) ||
                        principalKey.Equals(key, StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    var childCol = fk.Properties[0].GetColumnName();
                    var parentCol = fk.PrincipalKey.Properties[0].GetColumnName();
                    filters[key] =
                        $"{Quote(childCol)} IN (SELECT {Quote(parentCol)} FROM {Delimit(fk.PrincipalEntityType)} WHERE {parentFilter})";
                    changed = true;
                    break;
                }
            }
        }

        var owned = filters.Keys.ToList();
        var ordered = new List<string>();
        var visiting = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var done = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        void Visit(string key)
        {
            if (done.Contains(key) || !visiting.Add(key))
            {
                return;
            }

            // Delete rows that reference this table first.
            foreach (var other in owned)
            {
                if (other.Equals(key, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                if (byTable[other].GetForeignKeys().Any(fk =>
                        Key(fk.PrincipalEntityType).Equals(key, StringComparison.OrdinalIgnoreCase)))
                {
                    Visit(other);
                }
            }

            done.Add(key);
            ordered.Add(key);
        }

        foreach (var key in owned.OrderBy(k => k, StringComparer.OrdinalIgnoreCase))
        {
            Visit(key);
        }

        return ordered
            .Select(key => new OwnedTable(
                byTable[key].GetTableName()!,
                Delimit(byTable[key]),
                filters[key],
                byTable[key]))
            .ToList();
    }

    private static bool IsIdentityEntity(IEntityType entity) =>
        entity.ClrType == typeof(ApplicationUser) ||
        entity.ClrType.Namespace?.StartsWith("Microsoft.AspNetCore.Identity", StringComparison.Ordinal) == true;

    private static string Key(IEntityType entity) =>
        $"{entity.GetSchema()}.{entity.GetTableName()}";

    private string Delimit(IEntityType entity) =>
        dbContext.GetService<ISqlGenerationHelper>()
            .DelimitIdentifier(entity.GetTableName()!, entity.GetSchema());

    private string Quote(string identifier) =>
        dbContext.GetService<ISqlGenerationHelper>().DelimitIdentifier(identifier);

    private static string Truncate(string value, int max) =>
        value.Length <= max ? value : value[..max];
}
