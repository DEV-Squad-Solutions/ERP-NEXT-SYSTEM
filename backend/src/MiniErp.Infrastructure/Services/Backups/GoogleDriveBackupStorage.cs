using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>
/// Google Drive v3 over plain REST: OAuth refresh-token flow, resumable chunked upload with retry and
/// resume, post-upload verification (size + md5), download, delete. Credentials are read only from
/// server configuration and are never logged. Scope needed: https://www.googleapis.com/auth/drive.file.
/// Not exercised against the real Google service in the development sandbox (tested with a fake HTTP server).
/// </summary>
public sealed class GoogleDriveBackupStorage(HttpClient http, IOptions<BackupOptions> options, ILogger<GoogleDriveBackupStorage> logger, IGoogleDriveCredentialProvider? saved = null) : IBackupCloudStorage
{
    private readonly BackupOptions _o = options.Value;
    private string? _token;
    private DateTime _tokenExpiresUtc = DateTime.MinValue;
    private readonly SemaphoreSlim _tokenLock = new(1, 1);

    /// <summary>Server configuration, overridden by the connection made from the app when there is one.</summary>
    private GoogleDriveOptions D
    {
        get
        {
            var c = saved?.Get();
            if (c is null) return _o.GoogleDrive;
            var g = _o.GoogleDrive;
            return new GoogleDriveOptions
            {
                ClientId = c.ClientId, ClientSecret = c.ClientSecret, RefreshToken = c.RefreshToken, FolderId = c.FolderId,
                TokenEndpoint = g.TokenEndpoint, ApiBase = g.ApiBase, RetryBaseDelayMs = g.RetryBaseDelayMs,
            };
        }
    }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(D.ClientId) && !string.IsNullOrWhiteSpace(D.ClientSecret) &&
        !string.IsNullOrWhiteSpace(D.RefreshToken) && !string.IsNullOrWhiteSpace(D.FolderId);

    private int ChunkBytes => Math.Max(1, _o.DriveChunkSizeMb) * 256 * 1024 * 4; // multiple of 256 KiB (1 MiB units)

    private async Task<string> TokenAsync(CancellationToken ct, bool force = false)
    {
        await _tokenLock.WaitAsync(ct);
        try
        {
            if (!force && _token is not null && DateTime.UtcNow < _tokenExpiresUtc.AddMinutes(-2)) return _token;
            if (!IsConfigured) throw new InvalidOperationException("Google Drive is not configured on the server.");
            using var req = new HttpRequestMessage(HttpMethod.Post, D.TokenEndpoint)
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["client_id"] = D.ClientId!,
                    ["client_secret"] = D.ClientSecret!,
                    ["refresh_token"] = D.RefreshToken!,
                    ["grant_type"] = "refresh_token",
                }),
            };
            using var res = await http.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode)
                throw new HttpRequestException($"Google token refresh failed ({(int)res.StatusCode}).", null, res.StatusCode);
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            _token = doc.RootElement.GetProperty("access_token").GetString();
            var seconds = doc.RootElement.TryGetProperty("expires_in", out var e) ? e.GetInt32() : 3600;
            _tokenExpiresUtc = DateTime.UtcNow.AddSeconds(seconds);
            return _token!;
        }
        finally { _tokenLock.Release(); }
    }

    /// <summary>Sends an authorised request, refreshing the token once on 401 and retrying transient failures with backoff.</summary>
    private async Task<HttpResponseMessage> SendAsync(Func<HttpRequestMessage> build, CancellationToken ct, params HttpStatusCode[] acceptable)
    {
        Exception? last = null;
        var refreshed = false;
        for (var attempt = 0; attempt <= _o.DriveMaxRetries; attempt++)
        {
            if (attempt > 0) await Task.Delay(TimeSpan.FromMilliseconds(D.RetryBaseDelayMs * Math.Pow(2, attempt - 1)), ct);
            HttpResponseMessage? res = null;
            try
            {
                using var req = build();
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await TokenAsync(ct));
                res = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
                if (res.IsSuccessStatusCode || acceptable.Contains(res.StatusCode)) return res;
                if (res.StatusCode == HttpStatusCode.Unauthorized && !refreshed)
                {
                    refreshed = true;
                    await TokenAsync(ct, force: true);
                    res.Dispose();
                    attempt--;
                    continue;
                }
                var code = (int)res.StatusCode;
                var transient = code is 408 or 429 or >= 500;
                if (!transient) return res;
                last = new HttpRequestException($"Drive returned {code}.", null, res.StatusCode);
                res.Dispose();
            }
            catch (HttpRequestException ex) { last = ex; res?.Dispose(); }
            catch (IOException ex) { last = ex; res?.Dispose(); }
            catch (TaskCanceledException ex) when (!ct.IsCancellationRequested) { last = ex; res?.Dispose(); }
            logger.LogWarning("Drive request attempt {Attempt} failed: {Type}", attempt + 1, last?.GetType().Name);
        }
        throw new HttpRequestException("Google Drive request failed after retries.", last);
    }

    private static async Task EnsureAsync(HttpResponseMessage res, string what)
    {
        if (res.IsSuccessStatusCode) return;
        var body = await res.Content.ReadAsStringAsync();
        throw new HttpRequestException($"{what} failed ({(int)res.StatusCode}).", null, res.StatusCode);
    }

    public async Task<CloudUploadResult> UploadAsync(string localPath, string remoteName, string? description, CancellationToken ct)
    {
        var total = new FileInfo(localPath).Length;
        var localMd5 = await Md5Async(localPath, ct);
        var meta = JsonSerializer.Serialize(new { name = remoteName, parents = new[] { D.FolderId }, description });

        string? sessionUri = null;
        string? fileId = null;
        for (var restart = 0; restart < 3 && fileId is null; restart++)
        {
            using (var init = await SendAsync(() =>
            {
                var r = new HttpRequestMessage(HttpMethod.Post, $"{D.ApiBase}/upload/drive/v3/files?uploadType=resumable&fields=id,size,md5Checksum")
                { Content = new StringContent(meta, Encoding.UTF8, "application/json") };
                r.Headers.Add("X-Upload-Content-Length", total.ToString());
                r.Headers.Add("X-Upload-Content-Type", "application/octet-stream");
                return r;
            }, ct))
            {
                await EnsureAsync(init, "Starting the Drive upload");
                sessionUri = init.Headers.Location?.ToString() ?? throw new HttpRequestException("Drive did not return an upload session.");
            }

            long offset = 0;
            await using var fs = new FileStream(localPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
            var failures = 0;
            while (fileId is null)
            {
                var size = (int)Math.Min(ChunkBytes, total - offset);
                var buffer = new byte[size];
                fs.Position = offset;
                var read = 0;
                while (read < size) { var n = await fs.ReadAsync(buffer.AsMemory(read, size - read), ct); if (n == 0) break; read += n; }
                var from = offset;
                HttpResponseMessage res;
                try
                {
                    res = await SendAsync(() =>
                    {
                        var r = new HttpRequestMessage(HttpMethod.Put, sessionUri) { Content = new ByteArrayContent(buffer, 0, read) };
                        r.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                        r.Content.Headers.ContentRange = total == 0 ? null : new ContentRangeHeaderValue(from, from + read - 1, total);
                        return r;
                    }, ct, (HttpStatusCode)308);
                }
                catch (HttpRequestException) when (++failures <= 3)
                {
                    offset = await QueryOffsetAsync(sessionUri!, total, ct) ?? -1;
                    if (offset < 0) { offset = 0; break; } // session lost: start a new session
                    continue;
                }
                using (res)
                {
                    if ((int)res.StatusCode == 308)
                    {
                        offset = ParseNext(res);
                        continue;
                    }
                    if (res.StatusCode == HttpStatusCode.NotFound && ++failures <= 3) { offset = 0; break; }
                    await EnsureAsync(res, "Uploading to Drive");
                    using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
                    fileId = doc.RootElement.GetProperty("id").GetString();
                }
            }
        }
        if (fileId is null) throw new HttpRequestException("The Drive upload did not complete.");

        // Verify what Drive actually stored.
        using var check = await SendAsync(() => new HttpRequestMessage(HttpMethod.Get, $"{D.ApiBase}/drive/v3/files/{Uri.EscapeDataString(fileId)}?fields=id,size,md5Checksum,trashed"), ct);
        await EnsureAsync(check, "Verifying the Drive upload");
        using var meta2 = JsonDocument.Parse(await check.Content.ReadAsStringAsync(ct));
        var remoteSize = long.Parse(meta2.RootElement.GetProperty("size").GetString() ?? "-1");
        var remoteMd5 = meta2.RootElement.TryGetProperty("md5Checksum", out var m) ? m.GetString() : null;
        if (remoteSize != total || (remoteMd5 is not null && !string.Equals(remoteMd5, localMd5, StringComparison.OrdinalIgnoreCase)))
        {
            try { await DeleteAsync(fileId, CancellationToken.None); } catch { /* best effort */ }
            throw new InvalidDataException("Drive reports a different size or checksum than the local file. The upload was discarded.");
        }
        return new CloudUploadResult(fileId, remoteSize, remoteMd5);
    }

    private static long ParseNext(HttpResponseMessage res)
    {
        if (res.Headers.TryGetValues("Range", out var v))
        {
            var s = v.First(); // bytes=0-12345
            var dash = s.LastIndexOf('-');
            if (dash > 0 && long.TryParse(s[(dash + 1)..], out var last)) return last + 1;
        }
        return 0;
    }

    private async Task<long?> QueryOffsetAsync(string sessionUri, long total, CancellationToken ct)
    {
        try
        {
            using var res = await SendAsync(() =>
            {
                var r = new HttpRequestMessage(HttpMethod.Put, sessionUri) { Content = new ByteArrayContent([]) };
                r.Content.Headers.TryAddWithoutValidation("Content-Range", $"bytes */{total}");
                return r;
            }, ct, (HttpStatusCode)308, HttpStatusCode.NotFound);
            if ((int)res.StatusCode == 308) return ParseNext(res);
            return null;
        }
        catch (HttpRequestException) { return null; }
    }

    public async Task DownloadAsync(string fileId, string destinationPath, CancellationToken ct)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(destinationPath))!);
        using var res = await SendAsync(() => new HttpRequestMessage(HttpMethod.Get, $"{D.ApiBase}/drive/v3/files/{Uri.EscapeDataString(fileId)}?alt=media"), ct);
        await EnsureAsync(res, "Downloading from Drive");
        try
        {
            await using var src = await res.Content.ReadAsStreamAsync(ct);
            await using var dst = new FileStream(destinationPath, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true);
            await src.CopyToAsync(dst, ct);
        }
        catch { try { File.Delete(destinationPath); } catch { } throw; }
    }

    public async Task DeleteAsync(string fileId, CancellationToken ct)
    {
        using var res = await SendAsync(() => new HttpRequestMessage(HttpMethod.Delete, $"{D.ApiBase}/drive/v3/files/{Uri.EscapeDataString(fileId)}"), ct, HttpStatusCode.NotFound);
        if (res.StatusCode != HttpStatusCode.NotFound) await EnsureAsync(res, "Deleting from Drive");
    }

    public async Task<bool> ExistsAsync(string fileId, CancellationToken ct)
    {
        using var res = await SendAsync(() => new HttpRequestMessage(HttpMethod.Get, $"{D.ApiBase}/drive/v3/files/{Uri.EscapeDataString(fileId)}?fields=id,trashed"), ct, HttpStatusCode.NotFound);
        if (res.StatusCode == HttpStatusCode.NotFound) return false;
        await EnsureAsync(res, "Checking the Drive file");
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
        return !(doc.RootElement.TryGetProperty("trashed", out var t) && t.ValueKind == JsonValueKind.True);
    }

    public async Task<(bool Healthy, string Message)> CheckHealthAsync(CancellationToken ct)
    {
        if (!IsConfigured) return (false, "Google Drive credentials/folder are not configured on the server.");
        try
        {
            using var res = await SendAsync(() => new HttpRequestMessage(HttpMethod.Get, $"{D.ApiBase}/drive/v3/files/{Uri.EscapeDataString(D.FolderId!)}?fields=id,name"), ct, HttpStatusCode.NotFound);
            return res.IsSuccessStatusCode ? (true, "Connected.") : (false, $"Drive folder not reachable ({(int)res.StatusCode}).");
        }
        catch (Exception ex) { return (false, ex.Message); }
    }

    private static async Task<string> Md5Async(string path, CancellationToken ct)
    {
        await using var fs = File.OpenRead(path);
        return Convert.ToHexString(await MD5.HashDataAsync(fs, ct)).ToLowerInvariant();
    }
}
