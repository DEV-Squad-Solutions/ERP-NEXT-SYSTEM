namespace MiniErp.Domain.Entities.Backups;

public enum BackupFrequency
{
    EverySixHours = 1,
    Daily = 2,
    EveryThreeDays = 3,
    Weekly = 4,
    Monthly = 5,
}

public enum BackupType
{
    Scheduled = 1,
    Manual = 2,
    /// <summary>Safety backup taken automatically right before a restore.</summary>
    PreRestore = 3,
}

public enum BackupDestinationStatus
{
    /// <summary>The destination is switched off for this backup.</summary>
    NotRequested = 0,
    Pending = 1,
    Succeeded = 2,
    Failed = 3,
    /// <summary>Removed by retention (the history row stays).</summary>
    Deleted = 4,
}

public enum BackupVerificationStatus
{
    NotVerified = 0,
    /// <summary>Readable by the engine (RESTORE VERIFYONLY with CHECKSUM) and file checksum matched. Not proof of full correctness.</summary>
    Verified = 1,
    Failed = 2,
    /// <summary>A real restore into an isolated test database succeeded.</summary>
    TestRestored = 3,
}

public enum BackupOverallStatus
{
    Running = 0,
    Succeeded = 1,
    /// <summary>At least one destination worked and at least one failed.</summary>
    PartiallySucceeded = 2,
    Failed = 3,
}

public enum BackupRestoreStatus
{
    Running = 0,
    Succeeded = 1,
    /// <summary>The restore failed and the pre-restore safety backup was restored.</summary>
    FailedRolledBack = 2,
    /// <summary>The restore failed and the rollback also failed: manual recovery with the safety backup is needed.</summary>
    FailedRollbackFailed = 3,
    /// <summary>Refused before any change was made.</summary>
    Rejected = 4,
}

public enum BackupRestoreSource
{
    Local = 1,
    GoogleDrive = 2,
    /// <summary>A file uploaded by the admin (for example from another environment).</summary>
    Upload = 3,
}

/// <summary>How the backup content is produced. NativeSql uses the SQL Server BACKUP command (self-hosted or full-access hosting).
/// Logical makes the app read every table itself and write an encrypted snapshot file, for hosts where SQL BACKUP is not allowed.</summary>
public enum BackupMode
{
    NativeSql = 1,
    Logical = 2,
}

/// <summary>Single row (Id = 1) with the backup schedule and destination switches.</summary>
public sealed class BackupSettings
{
    public int Id { get; set; } = 1;

    /// <summary>Random id of this installation. Stored in every backup so a backup of another system is refused.</summary>
    public Guid InstanceId { get; set; } = Guid.NewGuid();

    public BackupFrequency Frequency { get; set; } = BackupFrequency.Daily;

    /// <summary>Local wall-clock time of day (first slot for every-6-hours).</summary>
    public TimeSpan TimeOfDay { get; set; } = new(1, 0, 0);

    public string TimeZoneId { get; set; } = "Africa/Cairo";

    public DayOfWeek WeeklyDay { get; set; } = DayOfWeek.Friday;

    /// <summary>1 to 31. When the month is shorter the last day is used.</summary>
    public int MonthlyDay { get; set; } = 1;

    /// <summary>First day of the every-3-days cycle (local date).</summary>
    public DateOnly ThreeDayAnchor { get; set; } = new(2026, 1, 1);

    public bool LocalEnabled { get; set; } = true;

    public bool GoogleDriveEnabled { get; set; } = true;

    /// <summary>Scheduled backups to keep for Daily / 3 days / Weekly / Monthly.</summary>
    public int RetentionCount { get; set; } = 55;

    /// <summary>Separate policy for every-6-hours backups (count).</summary>
    public int SixHourlyRetentionCount { get; set; } = 120;

    /// <summary>Optional extra limit in days for every-6-hours backups. Null means only the count applies.</summary>
    public int? SixHourlyRetentionDays { get; set; }

    public bool ScheduleEnabled { get; set; } = true;

    /// <summary>How new backups are produced. Existing backup rows keep the mode they were created with.</summary>
    public BackupMode Mode { get; set; } = BackupMode.NativeSql;

    /// <summary>Scheduled occurrences before this instant are ignored (set when the schedule changes).</summary>
    public DateTime EffectiveFromUtc { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public string? UpdatedBy { get; set; }
}

public sealed class BackupRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public string DatabaseName { get; set; } = string.Empty;

    public Guid InstanceId { get; set; }

    /// <summary>Informational: current fiscal year name(s) at backup time. The system has one database for all years.</summary>
    public string? FiscalYear { get; set; }

    public BackupType Type { get; set; }

    /// <summary>The mode this backup was created with (native SQL file or app-level logical dump).</summary>
    public BackupMode Kind { get; set; } = BackupMode.NativeSql;

    public BackupFrequency Frequency { get; set; }

    /// <summary>Scheduled occurrence this backup belongs to (UTC). Unique, so one occurrence runs once.</summary>
    public DateTime? ScheduledForUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? CompletedAtUtc { get; set; }

    public string FileName { get; set; } = string.Empty;

    /// <summary>Path of the encrypted file relative to the local root. Never returned to clients.</summary>
    public string? LocalRelativePath { get; set; }

    /// <summary>Size of the encrypted file in bytes.</summary>
    public long SizeBytes { get; set; }

    /// <summary>SHA-256 of the encrypted file (lower-case hex).</summary>
    public string? Sha256 { get; set; }

    public string? Md5 { get; set; }

    public string? EncryptionKeyId { get; set; }

    public BackupDestinationStatus LocalStatus { get; set; }

    public BackupDestinationStatus GoogleDriveStatus { get; set; }

    public string? GoogleDriveFileId { get; set; }

    public BackupVerificationStatus VerificationStatus { get; set; }

    public BackupOverallStatus OverallStatus { get; set; }

    public string? ErrorDetails { get; set; }

    public string CreatedBy { get; set; } = "system";

    public int UploadAttempts { get; set; }
}

public sealed class BackupRestoreOperation
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid BackupId { get; set; }

    public BackupRestoreSource Source { get; set; }

    public string TargetDatabase { get; set; } = string.Empty;

    public Guid? SafetyBackupId { get; set; }

    public BackupRestoreStatus Status { get; set; }

    public string RequestedBy { get; set; } = string.Empty;

    public DateTime StartedAtUtc { get; set; }

    public DateTime? CompletedAtUtc { get; set; }

    public string? Details { get; set; }
}

public sealed class BackupAuditEntry
{
    public long Id { get; set; }

    public DateTime OccurredOnUtc { get; set; }

    public string UserName { get; set; } = "system";

    /// <summary>Created, Verified, Uploaded, Deleted, Downloaded, RestoreStarted, RestoreSucceeded, RestoreFailed, SettingsChanged ...</summary>
    public string Action { get; set; } = string.Empty;

    public Guid? BackupId { get; set; }

    public string? Details { get; set; }
}
