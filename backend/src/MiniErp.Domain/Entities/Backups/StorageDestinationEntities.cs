namespace MiniErp.Domain.Entities.Backups;

public enum StorageProviderType
{
    /// <summary>Folder on the server (Windows drive or Linux path).</summary>
    Local = 1,
    /// <summary>UNC share or mounted network path (NAS). Access uses the service account of the API or an OS-level mount, never a password stored here.</summary>
    Network = 2,
    /// <summary>External or USB drive (mounted path).</summary>
    External = 3,
    GoogleDrive = 4,
}

public enum StorageConnectionStatus
{
    Unknown = 0,
    Connected = 1,
    Unavailable = 2,
    ReadOnly = 3,
    LowSpace = 4,
}

/// <summary>A place where backup copies are stored. Holds NO secrets: network and OAuth credentials live outside the database.</summary>
public sealed class StorageDestination
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string DisplayName { get; set; } = string.Empty;
    public StorageProviderType ProviderType { get; set; }
    /// <summary>Folder path (Local, Network, External) or cloud folder id (GoogleDrive).</summary>
    public string Path { get; set; } = string.Empty;
    /// <summary>Name of the secret (environment variable or vault entry) that holds credentials, if any. Never the secret itself.</summary>
    public string? CredentialRef { get; set; }
    public bool Enabled { get; set; } = true;
    public bool AutomaticBackupEnabled { get; set; } = true;
    public bool IsDefault { get; set; }
    public int Priority { get; set; } = 100;
    public int? RetentionCount { get; set; }
    public int? RetentionDays { get; set; }
    public StorageConnectionStatus ConnectionStatus { get; set; }
    public DateTime? LastConnectionCheckUtc { get; set; }
    public DateTime? LastSuccessfulBackupUtc { get; set; }
    public string? LastError { get; set; }
    public long? AvailableSpaceBytes { get; set; }
    public long? TotalSpaceBytes { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

/// <summary>One stored copy of one logical backup in one destination.</summary>
public sealed class BackupCopy
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BackupId { get; set; }
    public Guid StorageDestinationId { get; set; }
    /// <summary>Relative file path or Drive file id. Never returned to clients.</summary>
    public string? Location { get; set; }
    public long SizeBytes { get; set; }
    public BackupDestinationStatus UploadStatus { get; set; }
    public DateTime? UploadedAtUtc { get; set; }
    public BackupVerificationStatus VerificationStatus { get; set; }
    public string? LastError { get; set; }
    public int RetryCount { get; set; }
}
