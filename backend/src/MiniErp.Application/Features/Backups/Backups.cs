using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Common.Results;
using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Application.Features.Backups;

public sealed record BackupSettingsResponse(
    BackupFrequency Frequency,
    BackupMode Mode,
    string TimeOfDay,
    string TimeZoneId,
    DayOfWeek WeeklyDay,
    int MonthlyDay,
    string ThreeDayAnchor,
    bool LocalEnabled,
    bool GoogleDriveEnabled,
    int RetentionCount,
    int SixHourlyRetentionCount,
    int? SixHourlyRetentionDays,
    bool ScheduleEnabled,
    string RetentionSummary,
    DateTime? NextScheduledBackupUtc);

public sealed record BackupSettingsRequest(
    BackupFrequency Frequency,
    BackupMode Mode,
    string TimeOfDay,
    string TimeZoneId,
    DayOfWeek WeeklyDay,
    int MonthlyDay,
    string? ThreeDayAnchor,
    bool LocalEnabled,
    bool GoogleDriveEnabled,
    int RetentionCount,
    int SixHourlyRetentionCount,
    int? SixHourlyRetentionDays,
    bool ScheduleEnabled);

public sealed record BackupHistoryItem(
    Guid Id,
    string DatabaseName,
    string? FiscalYear,
    BackupType Type,
    BackupMode Kind,
    BackupFrequency Frequency,
    DateTime CreatedAtUtc,
    DateTime? CompletedAtUtc,
    string FileName,
    long SizeBytes,
    BackupDestinationStatus LocalStatus,
    BackupDestinationStatus GoogleDriveStatus,
    string? GoogleDriveFileId,
    string? Sha256,
    BackupVerificationStatus VerificationStatus,
    BackupOverallStatus OverallStatus,
    string? ErrorDetails,
    string CreatedBy,
    bool CanRestore,
    string? FailureHint = null,
    string? EncryptionKeyId = null);

public sealed class BackupHistoryFilter
{
    public string? Search { get; init; }
    public BackupType? Type { get; init; }
    public BackupOverallStatus? Status { get; init; }
    public BackupFrequency? Frequency { get; init; }
    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }
    /// <summary>createdAt, size, status, type. Default createdAt.</summary>
    public string? SortBy { get; init; }
    public bool Descending { get; init; } = true;
}

public sealed record BackupDestinationHealth(bool Enabled, bool Healthy, string Message);

public sealed record BackupDashboardResponse(
    DateTime? LastSuccessfulBackupUtc,
    DateTime? NextScheduledBackupUtc,
    int TotalBackups,
    int FailedBackups,
    BackupDestinationHealth LocalHealth,
    BackupDestinationHealth GoogleDriveHealth,
    string DatabaseName,
    string? FiscalYear,
    BackupFrequency Frequency,
    string RetentionSummary,
    bool RestoreEnabled,
    bool IsRestoring,
    bool AllowFromFileCredentials = false);

/// <summary>A manual backup is heavy, so the caller must say so explicitly (Confirm = true).</summary>
public sealed record CreateBackupRequest(string? Note, bool Confirm = false);

public sealed record RestorePreviewResponse(
    Guid BackupId,
    string DatabaseName,
    string? FiscalYear,
    DateTime BackupCreatedAtUtc,
    BackupType Type,
    long SizeBytes,
    BackupRestoreSource Source,
    bool LocalAvailable,
    bool GoogleDriveAvailable,
    string ConfirmationPhrase,
    string TargetDatabase,
    IReadOnlyList<string> Warnings);

public sealed record RestoreBackupRequest(
    BackupRestoreSource Source,
    /// <summary>Must equal the phrase returned by the preview for this exact backup.</summary>
    string ConfirmationPhrase,
    /// <summary>Optional: restore from this destination's copy of the SAME backup id (a verified BackupCopy). Never substitutes another backup.</summary>
    Guid? CopyDestinationId = null,
    /// <summary>KeepCurrent (default): this environment's current passwords/lockout survive the restore. FromFile: take logins from the backup (cross-environment).</summary>
    RestoreCredentialMode CredentialMode = RestoreCredentialMode.KeepCurrent);

public sealed record RestoreUploadRequest(string ConfirmationPhrase, RestoreCredentialMode CredentialMode = RestoreCredentialMode.KeepCurrent);

public enum RestoreCredentialMode { KeepCurrent = 0, FromFile = 1 }

public sealed record UploadRestoreInfo(string TargetDatabase, string ConfirmationPhrase, bool RestoreEnabled, IReadOnlyList<string> Warnings);

public sealed record RestoreResultResponse(
    Guid OperationId,
    Guid BackupId,
    BackupRestoreStatus Status,
    Guid? SafetyBackupId,
    string Message);

public sealed record BackupAuditEntryResponse(long Id, DateTime OccurredOnUtc, string UserName, string Action, Guid? BackupId, string? Details);

public static class BackupErrors
{
    public static Error NotFound(Guid id) => Error.NotFound("Backups.NotFound", $"لم يتم العثور على النسخة الاحتياطية {id}.");
    public static Error InvalidSettings(string message, string? field = null) => Error.Validation("Backups.InvalidSettings", message, field);
    public static Error NoDestination() => Error.Validation("Backups.NoDestination", "يجب تفعيل وجهة تخزين واحدة على الأقل (محلي أو Google Drive).");
    public static Error Busy() => Error.Conflict("Backups.Busy", "توجد عملية نسخ احتياطي أو استعادة قيد التنفيذ الآن.");
    public static Error FromFileDisabled() => Error.Forbidden("Backups.FromFileDisabled", "أخذ تسجيل الدخول من الملف غير مسموح على هذا الخادم (Backup:AllowFromFileCredentials). استخدم الاحتفاظ بالبيانات الحالية.");
    public static Error RestoreDisabled() => Error.Forbidden("Backups.RestoreDisabled", "الاستعادة غير مفعلة على هذا الخادم (Backup:RestoreEnabled).");
    public static Error ConfirmationMismatch() => Error.Validation("Backups.ConfirmationMismatch", "عبارة التأكيد غير مطابقة لهذه النسخة بالتحديد.", nameof(RestoreBackupRequest.ConfirmationPhrase));
    public static Error SourceUnavailable(BackupRestoreSource s) => Error.Conflict("Backups.SourceUnavailable", s == BackupRestoreSource.Local ? "النسخة غير متوفرة في التخزين المحلي." : "النسخة غير متوفرة على Google Drive.");
    public static Error NotRestorable() => Error.Conflict("Backups.NotRestorable", "هذه النسخة غير مكتملة أو فاشلة ولا يمكن استعادتها.");
    public static Error WrongDatabase(string detail) => Error.Conflict("Backups.WrongDatabase", $"النسخة لا تخص قاعدة البيانات الحالية: {detail}");
    public static Error IntegrityFailed(string detail) => Error.Conflict("Backups.IntegrityFailed", $"فشل التحقق من سلامة النسخة: {detail}");
    public static Error LogicalRestoreNotSupported() => Error.Conflict("Backups.LogicalRestoreNotSupported", "النسخ المنطقية (من داخل التطبيق) لا تدعم الاستعادة الذاتية بعد. استخدم النسخة للأرشفة أو الاستعادة اليدوية.");
}

public interface IBackupService : IScopedService
{
    Task<Result<BackupSettingsResponse>> GetSettingsAsync(CancellationToken ct = default);
    Task<Result<BackupSettingsResponse>> UpdateSettingsAsync(BackupSettingsRequest request, CancellationToken ct = default);
    Task<Result<BackupDashboardResponse>> GetDashboardAsync(CancellationToken ct = default);
    Task<Result<PagedResponse<BackupHistoryItem>>> GetHistoryAsync(PaginationRequest pagination, BackupHistoryFilter filter, CancellationToken ct = default);
    Task<Result<BackupHistoryItem>> GetByIdAsync(Guid id, CancellationToken ct = default);
    /// <summary>Resolves the encrypted local file of a backup so the admin can download it. Drive-only copies are not downloadable yet.</summary>
    Task<Result<BackupFileDownload>> GetDownloadAsync(Guid id, CancellationToken ct = default);
    Task<Result<BackupHistoryItem>> CreateManualBackupAsync(CreateBackupRequest request, CancellationToken ct = default);
    Task<Result<RestorePreviewResponse>> PreviewRestoreAsync(Guid id, BackupRestoreSource? source, CancellationToken ct = default);
    Task<Result<RestoreResultResponse>> RestoreAsync(Guid id, RestoreBackupRequest request, CancellationToken ct = default);
    /// <summary>Restore from an uploaded encrypted backup file plus the key of the environment that made it. Same checks, safety backup and rollback as restore by id. The caller owns (and deletes) nothing: the file at <paramref name="uploadedEncPath"/> is deleted here on success and failure.</summary>
    Task<Result<RestoreResultResponse>> RestoreFromUploadAsync(string uploadedEncPath, byte[] key, RestoreUploadRequest request, CancellationToken ct = default);
    Task<Result<UploadRestoreInfo>> GetUploadRestoreInfoAsync(CancellationToken ct = default);
    Task<Result<PagedResponse<BackupAuditEntryResponse>>> GetAuditAsync(PaginationRequest pagination, Guid? backupId, CancellationToken ct = default);
    /// <summary>Called by the scheduler: runs the due occurrence once, applies retention, returns whether a backup ran.</summary>
    Task<bool> RunDueScheduledBackupAsync(CancellationToken ct = default);
    /// <summary>Admin-only hard delete: removes the local file, the Drive copy, any extra destination copies and the history row itself. Audited.</summary>
    Task<Result<bool>> DeleteBackupAsync(Guid id, CancellationToken ct = default);
    Task<int> ReindexFromManifestsAsync(CancellationToken ct = default);
    /// <summary>Restores the newest good backup into an isolated test database when none was tested recently.</summary>
    Task<bool> RunPeriodicTestRestoreAsync(CancellationToken ct = default);
}

/// <summary>Result of reading a backup file header.</summary>
public sealed record BackupFileInfo(string DatabaseName, bool Readable, string? Detail);

/// <summary>An encrypted backup file ready for download: validated absolute path plus the stored file name.</summary>
public sealed record BackupFileDownload(string AbsolutePath, string FileName, long SizeBytes);

/// <summary>Talks to the database engine. SQL Server in production; tests use a file engine.</summary>
public interface IDatabaseBackupEngine
{
    Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct);
    /// <summary>Writes a plain engine backup (with checksum) to <paramref name="plainFilePath"/> (path as the DATABASE SERVER sees it).</summary>
    Task BackupAsync(string databaseName, string plainFilePath, CancellationToken ct);
    /// <summary>Reads the header and verifies the file (RESTORE VERIFYONLY on SQL Server). Does not prove full correctness.</summary>
    Task<BackupFileInfo> VerifyAsync(string plainFilePath, CancellationToken ct);
    /// <summary>Replaces the database with the content of the file. Disconnects other sessions first.</summary>
    Task RestoreAsync(string databaseName, string plainFilePath, CancellationToken ct);
    /// <summary>Restores into a NEW isolated database, checks it opens, then drops it.</summary>
    Task TestRestoreAsync(string sourceDatabaseName, string plainFilePath, CancellationToken ct);
    /// <summary>Basic health check after a restore (database online, key tables readable).</summary>
    Task<(bool Ok, string Detail)> HealthCheckAsync(string databaseName, CancellationToken ct);
    /// <summary>Engine that actually produced the last backup when it differs from the configured one (automatic fallback). Null otherwise.</summary>
    BackupMode? FallbackMode => null;
    /// <summary>Why the configured engine was abandoned (the raw error), set together with <see cref="FallbackMode"/>.</summary>
    string? FallbackReason => null;
}

public sealed record CloudUploadResult(string FileId, long SizeBytes, string? Md5);

public interface IBackupCloudStorage
{
    bool IsConfigured { get; }
    Task<CloudUploadResult> UploadAsync(string localPath, string remoteName, string? description, CancellationToken ct);
    Task DownloadAsync(string fileId, string destinationPath, CancellationToken ct);
    Task DeleteAsync(string fileId, CancellationToken ct);
    Task<bool> ExistsAsync(string fileId, CancellationToken ct);
    Task<(bool Healthy, string Message)> CheckHealthAsync(CancellationToken ct);
}

public sealed record BackupEncryptionHeader(string DatabaseName, Guid InstanceId, Guid BackupId, string? FiscalYear, DateTime CreatedAtUtc, string KeyId);

/// <summary>Keys the app generated and stored (protected) in the database.</summary>
public interface IBackupKeyStore
{
    /// <summary>The active key, creating and saving one the first time none exists.</summary>
    (string KeyId, byte[] Key) GetOrCreateActive(string? createdBy = null);
    /// <summary>Every stored key (active and retired), by key id.</summary>
    IReadOnlyDictionary<string, byte[]> LoadAll();
    /// <summary>Retires the active key and creates a new active one. Old keys stay.</summary>
    (string KeyId, byte[] Key) Rotate(string? createdBy);
    void Invalidate();
}

public interface IBackupEncryptor
{
    string ActiveKeyId { get; }
    /// <summary>Encrypts with AES-256-GCM in authenticated chunks. Throws when no key is configured.</summary>
    Task EncryptAsync(string plainPath, string encryptedPath, BackupEncryptionHeader header, CancellationToken ct);
    /// <summary>Decrypts and authenticates. Throws <see cref="System.Security.Cryptography.CryptographicException"/> on any tampering or wrong key.</summary>
    Task<BackupEncryptionHeader> DecryptAsync(string encryptedPath, string plainPath, CancellationToken ct);
    Task<BackupEncryptionHeader> ReadHeaderAsync(string encryptedPath, CancellationToken ct);
    /// <summary>Decrypts with a key supplied by the caller (a file from another environment). The key is only used from memory.</summary>
    Task<BackupEncryptionHeader> DecryptWithKeyAsync(string encryptedPath, string plainPath, byte[] key, CancellationToken ct);
}

/// <summary>Switches the API into maintenance mode while a restore runs.</summary>
public interface IBackupMaintenanceState
{
    bool IsRestoring { get; }
    IDisposable BeginRestore();
    /// <summary>Exclusive lock shared by backups, retention and restores. Null when another operation holds it.</summary>
    IDisposable? TryBeginOperation();
}

/// <summary>Run every minute by Hangfire. Safe to run concurrently or twice: one execution per scheduled occurrence.</summary>
public interface IBackupTickJob : IScopedService
{
    Task TickAsync(CancellationToken ct);
}

public sealed record BackupKeyInfo(string KeyId, bool IsActive, DateTime CreatedAtUtc, DateTime? RetiredAtUtc);
/// <summary>Source is "config" (a key set on the host, which wins), "app" (generated by the app) or "none" (created on the first backup or by an admin).</summary>
public sealed record BackupKeyStatus(string Source, string? ActiveKeyId, IReadOnlyList<BackupKeyInfo> Keys);
public sealed record BackupKeyPasswordRequest(string? Password);
public sealed record BackupKeyReveal(string KeyId, string KeyBase64, string FileName);

public interface IBackupKeyService
{
    Task<Result<BackupKeyStatus>> GetStatusAsync(CancellationToken ct);
    Task<Result<BackupKeyStatus>> EnsureAsync(CancellationToken ct);
    /// <summary>Admin with current password. New active key; old keys are kept so old backups stay readable.</summary>
    Task<Result<BackupKeyStatus>> RotateAsync(BackupKeyPasswordRequest request, CancellationToken ct);
    /// <summary>Admin with current password. Returns the active key for the owner to keep.</summary>
    Task<Result<BackupKeyReveal>> RevealAsync(BackupKeyPasswordRequest request, CancellationToken ct);
}
