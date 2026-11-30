using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

public sealed class StorageDestinationService(ApplicationDbContext db, ICurrentUserService currentUser, TimeProvider clock) : IStorageDestinationService
{
    private DateTime Now => clock.GetUtcNow().UtcDateTime;

    private static StorageDestinationResponse Map(StorageDestination d) => new(
        d.Id, d.DisplayName, d.ProviderType, d.Path, !string.IsNullOrEmpty(d.CredentialRef), d.Enabled, d.AutomaticBackupEnabled,
        d.IsDefault, d.Priority, d.RetentionCount, d.RetentionDays, d.ConnectionStatus, d.LastConnectionCheckUtc,
        d.LastSuccessfulBackupUtc, d.LastError, d.AvailableSpaceBytes, d.TotalSpaceBytes, d.CreatedAtUtc, d.UpdatedAtUtc);

    private void Audit(string action, string details)
    {
        var id = currentUser.GetUserId();
        db.BackupAuditEntries.Add(new BackupAuditEntry { OccurredOnUtc = Now, UserName = id.IsSuccess ? id.Value.ToString() : "system", Action = action, Details = details });
    }

    private static Error? Validate(StorageDestinationRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.DisplayName)) return Error.Validation("Backups.Destination.Name", "اسم الوجهة مطلوب.");
        if (r.ProviderType == StorageProviderType.GoogleDrive)
            return string.IsNullOrWhiteSpace(r.Path) ? Error.Validation("Backups.Destination.Path", "معرّف مجلد Google Drive مطلوب.") : null;
        var bad = FileStorageChecker.ValidatePath(r.Path);
        if (bad is not null) return Error.Validation("Backups.Destination.Path", bad);
        if (r.ProviderType == StorageProviderType.Network && r.Path.Contains(':') && r.Path.StartsWith(@"\\"))
            return Error.Validation("Backups.Destination.Path", "لا تضع بيانات دخول داخل المسار.");
        if (r.RetentionCount is < 1 || r.RetentionDays is < 1) return Error.Validation("Backups.Destination.Retention", "قيمة الاحتفاظ لازم تكون 1 أو أكتر.");
        return null;
    }

    public async Task<Result<IReadOnlyList<StorageDestinationResponse>>> ListAsync(CancellationToken ct = default)
    {
        var rows = await db.BackupStorageDestinations.AsNoTracking().OrderBy(x => x.Priority).ThenBy(x => x.DisplayName).ToListAsync(ct);
        return Result<IReadOnlyList<StorageDestinationResponse>>.Success(rows.Select(Map).ToList());
    }

    public async Task<Result<StorageDestinationResponse>> AddAsync(StorageDestinationRequest r, CancellationToken ct = default)
    {
        if (Validate(r) is { } err) return Result<StorageDestinationResponse>.Failure(err);
        if (await db.BackupStorageDestinations.AnyAsync(x => x.DisplayName == r.DisplayName.Trim(), ct))
            return Result<StorageDestinationResponse>.Failure(Error.Conflict("Backups.Destination.Duplicate", "في وجهة بنفس الاسم."));
        var d = new StorageDestination { CreatedAtUtc = Now };
        Apply(d, r);
        db.BackupStorageDestinations.Add(d);
        if (d.IsDefault) await ClearOtherDefaultsAsync(d.Id, ct);
        Audit("DestinationAdded", $"{d.DisplayName} ({d.ProviderType})");
        await db.SaveChangesAsync(ct);
        return Result<StorageDestinationResponse>.Success(Map(d));
    }

    private void Apply(StorageDestination d, StorageDestinationRequest r)
    {
        d.DisplayName = r.DisplayName.Trim(); d.ProviderType = r.ProviderType; d.Path = r.Path.Trim(); d.CredentialRef = string.IsNullOrWhiteSpace(r.CredentialRef) ? null : r.CredentialRef.Trim();
        d.Enabled = r.Enabled; d.AutomaticBackupEnabled = r.AutomaticBackupEnabled; d.IsDefault = r.IsDefault; d.Priority = r.Priority;
        d.RetentionCount = r.RetentionCount; d.RetentionDays = r.RetentionDays; d.UpdatedAtUtc = Now;
    }

    private async Task ClearOtherDefaultsAsync(Guid keep, CancellationToken ct)
    {
        foreach (var o in await db.BackupStorageDestinations.Where(x => x.IsDefault && x.Id != keep).ToListAsync(ct)) o.IsDefault = false;
    }

    public async Task<Result<StorageDestinationResponse>> UpdateAsync(Guid id, StorageDestinationRequest r, CancellationToken ct = default)
    {
        var d = await db.BackupStorageDestinations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (d is null) return Result<StorageDestinationResponse>.Failure(Error.NotFound("Backups.Destination.NotFound", "الوجهة غير موجودة."));
        if (Validate(r) is { } err) return Result<StorageDestinationResponse>.Failure(err);
        if (await db.BackupStorageDestinations.AnyAsync(x => x.DisplayName == r.DisplayName.Trim() && x.Id != id, ct))
            return Result<StorageDestinationResponse>.Failure(Error.Conflict("Backups.Destination.Duplicate", "في وجهة بنفس الاسم."));
        if (!r.Enabled && d.Enabled && await IsLastEnabledAsync(id, ct)) return Result<StorageDestinationResponse>.Failure(LastEnabledError);
        Apply(d, r);
        if (d.IsDefault) await ClearOtherDefaultsAsync(d.Id, ct);
        Audit("DestinationUpdated", $"{d.DisplayName} ({d.ProviderType})");
        await db.SaveChangesAsync(ct);
        return Result<StorageDestinationResponse>.Success(Map(d));
    }

    private static readonly Error LastEnabledError = Error.Conflict("Backups.Destination.LastEnabled", "لازم تفضل وجهة واحدة على الأقل مفعّلة.");

    private Task<bool> IsLastEnabledAsync(Guid id, CancellationToken ct) => db.BackupStorageDestinations.AllAsync(x => x.Id == id || !x.Enabled, ct);

    public async Task<Result<StorageDestinationResponse>> SetEnabledAsync(Guid id, bool enabled, CancellationToken ct = default)
    {
        var d = await db.BackupStorageDestinations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (d is null) return Result<StorageDestinationResponse>.Failure(Error.NotFound("Backups.Destination.NotFound", "الوجهة غير موجودة."));
        if (!enabled && d.Enabled && await IsLastEnabledAsync(id, ct)) return Result<StorageDestinationResponse>.Failure(LastEnabledError);
        d.Enabled = enabled; d.UpdatedAtUtc = Now;
        Audit(enabled ? "DestinationEnabled" : "DestinationDisabled", d.DisplayName);
        await db.SaveChangesAsync(ct);
        return Result<StorageDestinationResponse>.Success(Map(d));
    }

    public async Task<Result<StorageDestinationResponse>> TestAsync(Guid id, CancellationToken ct = default)
    {
        var d = await db.BackupStorageDestinations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (d is null) return Result<StorageDestinationResponse>.Failure(Error.NotFound("Backups.Destination.NotFound", "الوجهة غير موجودة."));
        if (d.ProviderType == StorageProviderType.GoogleDrive)
        {
            d.ConnectionStatus = StorageConnectionStatus.Unknown; d.LastError = "اختبار Google Drive يحتاج ربط OAuth (غير مفعّل بعد).";
        }
        else
        {
            var c = await Task.Run(() => FileStorageChecker.Check(d.Path), ct);
            d.ConnectionStatus = c.Status; d.AvailableSpaceBytes = c.AvailableBytes; d.TotalSpaceBytes = c.TotalBytes;
            d.LastError = c.Status is StorageConnectionStatus.Connected ? null : c.Message;
        }
        d.LastConnectionCheckUtc = Now;
        Audit("DestinationTested", $"{d.DisplayName}: {d.ConnectionStatus}");
        await db.SaveChangesAsync(ct);
        return Result<StorageDestinationResponse>.Success(Map(d));
    }

    public async Task<Result> RemoveAsync(Guid id, CancellationToken ct = default)
    {
        var d = await db.BackupStorageDestinations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (d is null) return Result.Failure(Error.NotFound("Backups.Destination.NotFound", "الوجهة غير موجودة."));
        if (d.Enabled && await IsLastEnabledAsync(id, ct)) return Result.Failure(LastEnabledError);
        db.BackupStorageDestinations.Remove(d);
        Audit("DestinationRemoved", d.DisplayName + " (config only, files kept)");
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<BackupCopyResponse>>> ListCopiesAsync(Guid backupId, CancellationToken ct = default)
    {
        var rows = await (from c in db.BackupCopies.AsNoTracking()
                          join d in db.BackupStorageDestinations.AsNoTracking() on c.StorageDestinationId equals d.Id
                          where c.BackupId == backupId
                          orderby d.Priority
                          select new BackupCopyResponse(d.Id, d.DisplayName, d.ProviderType, c.UploadStatus, c.SizeBytes, c.UploadedAtUtc, c.VerificationStatus, c.LastError, c.RetryCount)).ToListAsync(ct);
        return Result<IReadOnlyList<BackupCopyResponse>>.Success(rows);
    }
}
