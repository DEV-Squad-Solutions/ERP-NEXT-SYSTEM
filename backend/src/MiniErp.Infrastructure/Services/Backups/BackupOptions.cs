namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Configuration section "Backup". Secrets (encryption key, Google credentials) come from
/// environment variables or key files outside the database and the source tree.</summary>
public sealed class BackupOptions
{
    public const string SectionName = "Backup";

    /// <summary>Root folder for encrypted local backups (as seen by the API). Layout: root/Database/Year/file.</summary>
    public string LocalRoot { get; set; } = "backups";

    /// <summary>Folder where the SQL Server service writes/reads plain .bak files, as the SQL SERVER sees it.</summary>
    public string SqlStagingDirectory { get; set; } = "backups/staging";

    /// <summary>The same folder as the API sees it (equal to SqlStagingDirectory when both run on one machine, or a shared mount).</summary>
    public string? ApiStagingDirectory { get; set; }

    /// <summary>Restore stays off until an operator enables it on purpose.</summary>
    public bool RestoreEnabled { get; set; }

    /// <summary>Lets a restore take logins from the file (FromFile). OFF by default: older backups may hold exposed credentials. Turn on only for a trusted file from another environment.</summary>
    public bool AllowFromFileCredentials { get; set; }

    /// <summary>Base64 of a 32-byte key. Prefer the environment variable Backup__EncryptionKeyBase64.</summary>
    public string? EncryptionKeyBase64 { get; set; }

    /// <summary>File holding the base64 key (outside the repository and outside the backup folder).</summary>
    public string? EncryptionKeyFile { get; set; }

    /// <summary>Extra keys for rotation: key id to base64. Old backups stay readable while the active key is new.</summary>
    public Dictionary<string, string> RetiredKeys { get; set; } = new();

    public GoogleDriveOptions GoogleDrive { get; set; } = new();

    public int DriveMaxRetries { get; set; } = 5;

    public int DriveChunkSizeMb { get; set; } = 8;

    /// <summary>A real test restore into an isolated database runs at most this often (days). 0 turns it off.</summary>
    public int TestRestoreEveryDays { get; set; } = 7;

    public int StuckRunningMinutes { get; set; } = 240;

    public string StagingApiPath(string contentRoot)
    {
        var p = string.IsNullOrWhiteSpace(ApiStagingDirectory) ? SqlStagingDirectory : ApiStagingDirectory!;
        return Path.IsPathRooted(p) ? p : Path.Combine(contentRoot, p);
    }
}

public sealed class GoogleDriveOptions
{
    public string? ClientId { get; set; }
    public string? ClientSecret { get; set; }
    public string? RefreshToken { get; set; }
    /// <summary>Drive folder that receives the backups.</summary>
    public string? FolderId { get; set; }
    public string TokenEndpoint { get; set; } = "https://oauth2.googleapis.com/token";
    public string AuthEndpoint { get; set; } = "https://accounts.google.com/o/oauth2/v2/auth";
    /// <summary>Public https address of this API, e.g. https://example.runasp.net. Used for the Google redirect URI when the request host is not the public one.</summary>
    public string? PublicBaseUrl { get; set; }
    public string ApiBase { get; set; } = "https://www.googleapis.com";
    public int RetryBaseDelayMs { get; set; } = 1000;
}
