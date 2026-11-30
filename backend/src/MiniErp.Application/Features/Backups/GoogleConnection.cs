using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.Backups;

public sealed record GoogleConnectionStatus(bool ClientConfigured, bool Connected, string? AccountEmail, string? ClientId, string RedirectUri, DateTime? ConnectedAtUtc);

public sealed record GoogleClientRequest(string ClientId, string ClientSecret);

public sealed record GoogleConnectRequest(string ReturnUrl);

public sealed record GoogleConnectResponse(string AuthUrl);

public sealed record GoogleCallbackResult(bool Success, string ReturnUrl, string? Reason);

/// <summary>Plain credentials for the Drive uploader. Never serialised or logged.</summary>
public sealed record GoogleDriveCredentials(string ClientId, string ClientSecret, string RefreshToken, string FolderId);

public interface IGoogleDriveCredentialProvider
{
    /// <summary>Credentials saved by the in-app connection, or null when the app is not connected.</summary>
    GoogleDriveCredentials? Get();
    void Invalidate();
}

public interface IGoogleConnectionService : IScopedService
{
    Task<Result<GoogleConnectionStatus>> GetStatusAsync(string redirectUri, CancellationToken ct = default);
    Task<Result<GoogleConnectionStatus>> SaveClientAsync(GoogleClientRequest request, string redirectUri, CancellationToken ct = default);
    Task<Result<GoogleConnectResponse>> BeginAsync(GoogleConnectRequest request, string redirectUri, CancellationToken ct = default);
    Task<GoogleCallbackResult> CompleteAsync(string? code, string? state, string? error, string redirectUri, CancellationToken ct = default);
    Task<Result<GoogleConnectionStatus>> DisconnectAsync(string redirectUri, CancellationToken ct = default);
}
