using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Reads the saved Drive connection (secrets unprotected) for the uploader. Cached briefly so IsConfigured stays cheap.</summary>
public sealed class GoogleDriveCredentialProvider(IServiceScopeFactory scopes, IDataProtectionProvider dp) : IGoogleDriveCredentialProvider
{
    private readonly object _gate = new();
    private GoogleDriveCredentials? _cached;
    private DateTime _loadedUtc = DateTime.MinValue;

    public void Invalidate() { lock (_gate) _loadedUtc = DateTime.MinValue; }

    public GoogleDriveCredentials? Get()
    {
        lock (_gate)
        {
            if (DateTime.UtcNow - _loadedUtc < TimeSpan.FromSeconds(20)) return _cached;
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var c = db.Set<BackupGoogleConnection>().AsNoTracking().FirstOrDefault(x => x.Id == 1);
                var p = dp.CreateProtector(GoogleConnectionService.Purpose);
                _cached = c is { ClientId: not null, ProtectedClientSecret: not null, ProtectedRefreshToken: not null, FolderId: not null }
                    ? new GoogleDriveCredentials(c.ClientId, p.Unprotect(c.ProtectedClientSecret), p.Unprotect(c.ProtectedRefreshToken), c.FolderId)
                    : null;
            }
            catch { _cached = null; }
            _loadedUtc = DateTime.UtcNow;
            return _cached;
        }
    }
}

/// <summary>
/// Google OAuth (authorization-code flow, offline access, scope drive.file) started from the app. The client id/secret
/// are created by the owner in Google Cloud and saved here; the tokens never reach the browser or the logs.
/// Not exercised against real Google in the development sandbox (tests use a fake HTTP handler).
/// </summary>
public sealed class GoogleConnectionService(
    ApplicationDbContext db, IHttpClientFactory httpFactory, IDataProtectionProvider dp, IGoogleDriveCredentialProvider creds,
    IOptions<BackupOptions> options, ICurrentUserService currentUser, TimeProvider clock) : IGoogleConnectionService
{
    public const string Purpose = "MiniErp.Backups.GoogleDrive.v1";
    private const string Scope = "https://www.googleapis.com/auth/drive.file openid email";
    private IDataProtector P => dp.CreateProtector(Purpose);
    private GoogleDriveOptions O => options.Value.GoogleDrive;
    private DateTime Now => clock.GetUtcNow().UtcDateTime;

    private async Task<BackupGoogleConnection> RowAsync(CancellationToken ct)
    {
        var c = db.Set<BackupGoogleConnection>().Local.FirstOrDefault(x => x.Id == 1)
            ?? await db.Set<BackupGoogleConnection>().FirstOrDefaultAsync(x => x.Id == 1, ct);
        if (c is null) { c = new BackupGoogleConnection(); db.Set<BackupGoogleConnection>().Add(c); }
        return c;
    }

    private static GoogleConnectionStatus Map(BackupGoogleConnection c, string redirectUri) =>
        new(!string.IsNullOrEmpty(c.ClientId) && !string.IsNullOrEmpty(c.ProtectedClientSecret),
            !string.IsNullOrEmpty(c.ProtectedRefreshToken) && !string.IsNullOrEmpty(c.FolderId), c.AccountEmail, c.ClientId, redirectUri, c.ConnectedAtUtc);

    private void Audit(string action, string details)
    {
        var id = currentUser.GetUserId();
        db.BackupAuditEntries.Add(new BackupAuditEntry { OccurredOnUtc = Now, UserName = id.IsSuccess ? id.Value.ToString() : "system", Action = action, Details = details });
    }

    public async Task<Result<GoogleConnectionStatus>> GetStatusAsync(string redirectUri, CancellationToken ct = default)
    {
        var c = await db.Set<BackupGoogleConnection>().AsNoTracking().FirstOrDefaultAsync(x => x.Id == 1, ct) ?? new BackupGoogleConnection();
        return Result<GoogleConnectionStatus>.Success(Map(c, redirectUri));
    }

    public async Task<Result<GoogleConnectionStatus>> SaveClientAsync(GoogleClientRequest r, string redirectUri, CancellationToken ct = default)
    {
        var id = r.ClientId?.Trim() ?? "";
        var secret = r.ClientSecret?.Trim() ?? "";
        if (id.Length < 10 || id.Length > 300 || id.Any(char.IsWhiteSpace)) return Result<GoogleConnectionStatus>.Failure(Error.Validation("Backups.Google.ClientId", "Client ID غير صحيح.", nameof(r.ClientId)));
        if (secret.Length < 8 || secret.Length > 300 || secret.Any(char.IsWhiteSpace)) return Result<GoogleConnectionStatus>.Failure(Error.Validation("Backups.Google.ClientSecret", "Client secret غير صحيح.", nameof(r.ClientSecret)));
        var c = await RowAsync(ct);
        if (c.ClientId != id)
        {
            // A different client invalidates the old refresh token.
            c.ProtectedRefreshToken = null; c.FolderId = null; c.AccountEmail = null; c.ConnectedAtUtc = null;
        }
        c.ClientId = id;
        c.ProtectedClientSecret = P.Protect(secret);
        Audit("GoogleClientSaved", "Google OAuth client saved (secret not logged)");
        await db.SaveChangesAsync(ct);
        creds.Invalidate();
        return Result<GoogleConnectionStatus>.Success(Map(c, redirectUri));
    }

    public async Task<Result<GoogleConnectResponse>> BeginAsync(GoogleConnectRequest r, string redirectUri, CancellationToken ct = default)
    {
        if (!Uri.TryCreate(r.ReturnUrl, UriKind.Absolute, out var ret) || ret.Scheme is not ("http" or "https"))
            return Result<GoogleConnectResponse>.Failure(Error.Validation("Backups.Google.ReturnUrl", "عنوان العودة غير صحيح.", nameof(r.ReturnUrl)));
        var c = await RowAsync(ct);
        if (string.IsNullOrEmpty(c.ClientId) || string.IsNullOrEmpty(c.ProtectedClientSecret))
            return Result<GoogleConnectResponse>.Failure(Error.Validation("Backups.Google.NoClient", "احفظ Client ID و Client secret أولاً."));
        var state = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        c.PendingState = state; c.PendingStateExpiresUtc = Now.AddMinutes(10); c.PendingReturnUrl = ret.ToString();
        await db.SaveChangesAsync(ct);
        var q = new Dictionary<string, string>
        {
            ["client_id"] = c.ClientId!, ["redirect_uri"] = redirectUri, ["response_type"] = "code", ["scope"] = Scope,
            ["access_type"] = "offline", ["prompt"] = "consent", ["state"] = state,
        };
        var url = O.AuthEndpoint + "?" + string.Join("&", q.Select(kv => Uri.EscapeDataString(kv.Key) + "=" + Uri.EscapeDataString(kv.Value)));
        return Result<GoogleConnectResponse>.Success(new GoogleConnectResponse(url));
    }

    public async Task<GoogleCallbackResult> CompleteAsync(string? code, string? state, string? error, string redirectUri, CancellationToken ct = default)
    {
        var c = await db.Set<BackupGoogleConnection>().FirstOrDefaultAsync(x => x.Id == 1, ct);
        // Unknown, expired or reused state: do nothing and send nobody anywhere we did not store.
        if (c?.PendingState is null || string.IsNullOrEmpty(state) || c.PendingStateExpiresUtc is null || c.PendingStateExpiresUtc < Now
            || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(c.PendingState), Encoding.UTF8.GetBytes(state)))
            return new GoogleCallbackResult(false, c?.PendingReturnUrl ?? "", "state");
        var ret = c.PendingReturnUrl ?? "";
        c.PendingState = null; c.PendingStateExpiresUtc = null; c.PendingReturnUrl = null;
        try
        {
            if (!string.IsNullOrEmpty(error) || string.IsNullOrWhiteSpace(code)) { await db.SaveChangesAsync(ct); return new GoogleCallbackResult(false, ret, "denied"); }
            var http = httpFactory.CreateClient("google-oauth");
            using var req = new HttpRequestMessage(HttpMethod.Post, O.TokenEndpoint)
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["code"] = code!, ["client_id"] = c.ClientId!, ["client_secret"] = P.Unprotect(c.ProtectedClientSecret!),
                    ["redirect_uri"] = redirectUri, ["grant_type"] = "authorization_code",
                }),
            };
            using var res = await http.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) { await db.SaveChangesAsync(ct); return new GoogleCallbackResult(false, ret, "token"); }
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            var root = doc.RootElement;
            var refresh = root.TryGetProperty("refresh_token", out var rt) ? rt.GetString() : null;
            var access = root.TryGetProperty("access_token", out var at) ? at.GetString() : null;
            if (string.IsNullOrEmpty(refresh) || string.IsNullOrEmpty(access)) { await db.SaveChangesAsync(ct); return new GoogleCallbackResult(false, ret, "norefresh"); }

            // Create (or reuse) the app's own folder. drive.file only sees files this app creates.
            using var mk = new HttpRequestMessage(HttpMethod.Post, $"{O.ApiBase}/drive/v3/files?fields=id")
            {
                Content = new StringContent(JsonSerializer.Serialize(new { name = "MiniERP Backups", mimeType = "application/vnd.google-apps.folder" }), Encoding.UTF8, "application/json"),
            };
            mk.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            using var mkRes = await http.SendAsync(mk, ct);
            if (!mkRes.IsSuccessStatusCode) { await db.SaveChangesAsync(ct); return new GoogleCallbackResult(false, ret, "folder"); }
            using var mkDoc = JsonDocument.Parse(await mkRes.Content.ReadAsStringAsync(ct));
            var folderId = mkDoc.RootElement.GetProperty("id").GetString();

            c.ProtectedRefreshToken = P.Protect(refresh!);
            c.FolderId = folderId; c.AccountEmail = EmailFromIdToken(root); c.ConnectedAtUtc = Now;
            Audit("GoogleConnected", $"Google Drive connected ({c.AccountEmail ?? "account unknown"})");
            await db.SaveChangesAsync(ct);
            creds.Invalidate();
            return new GoogleCallbackResult(true, ret, null);
        }
        catch (Exception)
        {
            try { await db.SaveChangesAsync(ct); } catch { /* state already consumed in memory only */ }
            return new GoogleCallbackResult(false, ret, "error");
        }
    }

    private static string? EmailFromIdToken(JsonElement root)
    {
        try
        {
            if (!root.TryGetProperty("id_token", out var t) || t.GetString() is not { } jwt) return null;
            var part = jwt.Split('.')[1].Replace('-', '+').Replace('_', '/');
            part = part.PadRight(part.Length + (4 - part.Length % 4) % 4, '=');
            using var d = JsonDocument.Parse(Convert.FromBase64String(part));
            return d.RootElement.TryGetProperty("email", out var e) ? e.GetString() : null;
        }
        catch { return null; }
    }

    public async Task<Result<GoogleConnectionStatus>> DisconnectAsync(string redirectUri, CancellationToken ct = default)
    {
        var c = await RowAsync(ct);
        c.ProtectedRefreshToken = null; c.FolderId = null; c.AccountEmail = null; c.ConnectedAtUtc = null; c.PendingState = null;
        Audit("GoogleDisconnected", "Google Drive disconnected (existing Drive files stay in the account)");
        await db.SaveChangesAsync(ct);
        creds.Invalidate();
        return Result<GoogleConnectionStatus>.Success(Map(c, redirectUri));
    }
}
