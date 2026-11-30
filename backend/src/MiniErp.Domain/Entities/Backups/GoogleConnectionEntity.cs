namespace MiniErp.Domain.Entities.Backups;

/// <summary>
/// The one Google Drive connection made from the app (OAuth, scope drive.file). Single row (Id = 1).
/// ProtectedClientSecret and ProtectedRefreshToken hold ASP.NET Data Protection payloads, never plain text.
/// </summary>
public sealed class BackupGoogleConnection
{
    public int Id { get; set; } = 1;
    public string? ClientId { get; set; }
    public string? ProtectedClientSecret { get; set; }
    public string? ProtectedRefreshToken { get; set; }
    public string? FolderId { get; set; }
    public string? AccountEmail { get; set; }
    public DateTime? ConnectedAtUtc { get; set; }

    /// <summary>One-time value that ties the Google redirect to the admin who started it.</summary>
    public string? PendingState { get; set; }
    public DateTime? PendingStateExpiresUtc { get; set; }
    public string? PendingReturnUrl { get; set; }
}
