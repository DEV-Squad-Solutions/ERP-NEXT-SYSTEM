using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Application.Features.Backups;

/// <summary>Never contains a path secret or credential. Path is shown to Admins only (controller is Admin-only).</summary>
public sealed record StorageDestinationResponse(
    Guid Id, string DisplayName, StorageProviderType ProviderType, string Path, bool HasCredentialRef,
    bool Enabled, bool AutomaticBackupEnabled, bool IsDefault, int Priority, int? RetentionCount, int? RetentionDays,
    StorageConnectionStatus ConnectionStatus, DateTime? LastConnectionCheckUtc, DateTime? LastSuccessfulBackupUtc,
    string? LastError, long? AvailableSpaceBytes, long? TotalSpaceBytes, DateTime CreatedAtUtc, DateTime UpdatedAtUtc);

public sealed record StorageDestinationRequest(
    string DisplayName, StorageProviderType ProviderType, string Path, string? CredentialRef,
    bool Enabled = true, bool AutomaticBackupEnabled = true, bool IsDefault = false, int Priority = 100,
    int? RetentionCount = null, int? RetentionDays = null);

public sealed record StorageCheckResult(StorageConnectionStatus Status, string Message, long? AvailableBytes, long? TotalBytes);

public sealed record BackupCopyResponse(Guid StorageDestinationId, string DestinationName, StorageProviderType ProviderType, BackupDestinationStatus UploadStatus,
    long SizeBytes, DateTime? UploadedAtUtc, BackupVerificationStatus VerificationStatus, string? LastError, int RetryCount);

public interface IStorageDestinationService : IScopedService
{
    Task<Result<IReadOnlyList<StorageDestinationResponse>>> ListAsync(CancellationToken ct = default);
    Task<Result<StorageDestinationResponse>> AddAsync(StorageDestinationRequest request, CancellationToken ct = default);
    Task<Result<StorageDestinationResponse>> UpdateAsync(Guid id, StorageDestinationRequest request, CancellationToken ct = default);
    Task<Result<StorageDestinationResponse>> SetEnabledAsync(Guid id, bool enabled, CancellationToken ct = default);
    Task<Result<StorageDestinationResponse>> TestAsync(Guid id, CancellationToken ct = default);
    /// <summary>Removes the configuration only. Existing backup files and copy rows stay.</summary>
    Task<Result<IReadOnlyList<BackupCopyResponse>>> ListCopiesAsync(Guid backupId, CancellationToken ct = default);
    Task<Result> RemoveAsync(Guid id, CancellationToken ct = default);
}
