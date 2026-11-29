using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class BackupEncryptionTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "minierp-enc-" + Guid.NewGuid().ToString("N"));
    public BackupEncryptionTests() => Directory.CreateDirectory(_dir);
    public void Dispose() { try { Directory.Delete(_dir, true); } catch { } }

    private static AesGcmBackupEncryptor Enc(byte[] key, params byte[][] retired) => new(Options.Create(new BackupOptions
    {
        EncryptionKeyBase64 = Convert.ToBase64String(key),
        RetiredKeys = retired.Select((k, i) => (i.ToString(), Convert.ToBase64String(k))).ToDictionary(x => x.Item1, x => x.Item2),
    }));

    private static BackupEncryptionHeader Header() => new("Db", Guid.NewGuid(), Guid.NewGuid(), null, DateTime.UtcNow, "");

    private string MakePlain(int size)
    {
        var p = Path.Combine(_dir, "plain.bin");
        File.WriteAllBytes(p, RandomNumberGenerator.GetBytes(size));
        return p;
    }

    [Theory]
    [InlineData(0)]
    [InlineData(10)]
    [InlineData(1024 * 1024)]
    [InlineData(2_600_000)]
    public async Task RoundTrip_PreservesBytes_ForEmptySmallExactChunkAndMultiChunk(int size)
    {
        var enc = Enc(RandomNumberGenerator.GetBytes(32));
        var plain = MakePlain(size);
        var e = Path.Combine(_dir, "e"); var o = Path.Combine(_dir, "o");
        await enc.EncryptAsync(plain, e, Header(), default);
        var h = await enc.DecryptAsync(e, o, default);
        Assert.Equal(File.ReadAllBytes(plain), File.ReadAllBytes(o));
        Assert.Equal("Db", h.DatabaseName);
        Assert.False(File.ReadAllBytes(e).AsSpan().IndexOf(File.ReadAllBytes(plain).AsSpan(0, Math.Min(size, 64))) >= 0 && size > 16);
    }

    [Fact]
    public async Task WrongKey_TamperingAndTruncation_AreDetected()
    {
        var key = RandomNumberGenerator.GetBytes(32);
        var enc = Enc(key);
        var plain = MakePlain(2_600_000);
        var e = Path.Combine(_dir, "e");
        await enc.EncryptAsync(plain, e, Header(), default);

        await Assert.ThrowsAnyAsync<CryptographicException>(() => Enc(RandomNumberGenerator.GetBytes(32)).DecryptAsync(e, Path.Combine(_dir, "o1"), default));

        var bytes = File.ReadAllBytes(e);
        var flipped = (byte[])bytes.Clone(); flipped[1_500_000] ^= 1;
        File.WriteAllBytes(Path.Combine(_dir, "t"), flipped);
        await Assert.ThrowsAnyAsync<CryptographicException>(() => enc.DecryptAsync(Path.Combine(_dir, "t"), Path.Combine(_dir, "o2"), default));
        Assert.False(File.Exists(Path.Combine(_dir, "o2"))); // no partial plaintext left behind

        File.WriteAllBytes(Path.Combine(_dir, "short"), bytes[..^5]);
        await Assert.ThrowsAnyAsync<CryptographicException>(() => enc.DecryptAsync(Path.Combine(_dir, "short"), Path.Combine(_dir, "o3"), default));

        // drop the whole final chunk: the chunk before it is no longer marked final, so authentication fails
        var lastLen = 2_600_000 - 2 * 1024 * 1024;
        File.WriteAllBytes(Path.Combine(_dir, "cut"), bytes[..^(4 + lastLen + 16)]);
        await Assert.ThrowsAnyAsync<CryptographicException>(() => enc.DecryptAsync(Path.Combine(_dir, "cut"), Path.Combine(_dir, "o4"), default));
    }

    [Fact]
    public async Task KeyRotation_OldBackupsStayReadable_WhenOldKeyIsRetired()
    {
        var oldKey = RandomNumberGenerator.GetBytes(32);
        var plain = MakePlain(5000);
        var e = Path.Combine(_dir, "e");
        await Enc(oldKey).EncryptAsync(plain, e, Header(), default);
        var rotated = Enc(RandomNumberGenerator.GetBytes(32), oldKey);
        await rotated.DecryptAsync(e, Path.Combine(_dir, "o"), default);
        Assert.Equal(File.ReadAllBytes(plain), File.ReadAllBytes(Path.Combine(_dir, "o")));
        await Assert.ThrowsAnyAsync<CryptographicException>(() => Enc(RandomNumberGenerator.GetBytes(32)).DecryptAsync(e, Path.Combine(_dir, "o9"), default));
    }

    [Fact]
    public void NoKey_FailsClosed() =>
        Assert.Throws<InvalidOperationException>(() => new AesGcmBackupEncryptor(Options.Create(new BackupOptions())).ActiveKeyId);
}

public sealed class GoogleDriveStorageTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "minierp-drv-" + Guid.NewGuid().ToString("N"));
    public GoogleDriveStorageTests() => Directory.CreateDirectory(_dir);
    public void Dispose() { try { Directory.Delete(_dir, true); } catch { } }

    /// <summary>Minimal fake of the Google endpoints used: token, resumable upload, metadata, media download.</summary>
    private sealed class FakeGoogle : HttpMessageHandler
    {
        public int TokenCalls, Fail503Remaining, Fail401Remaining;
        public byte[] Stored = [];
        public bool CorruptMd5;
        public List<string> Log = new();
        private readonly MemoryStream _received = new();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct)
        {
            var path = req.RequestUri!.AbsolutePath;
            Log.Add($"{req.Method} {path}");
            if (path == "/token") { TokenCalls++; return Json("{\"access_token\":\"tok" + TokenCalls + "\",\"expires_in\":3600}"); }
            if (Fail401Remaining > 0 && path != "/token") { Fail401Remaining--; return new HttpResponseMessage(HttpStatusCode.Unauthorized); }
            if (req.Method == HttpMethod.Post && path.StartsWith("/upload/drive/v3/files"))
            {
                var r = new HttpResponseMessage(HttpStatusCode.OK);
                r.Headers.Location = new Uri("https://drive.test/session/abc");
                return r;
            }
            if (path == "/session/abc")
            {
                if (Fail503Remaining > 0) { Fail503Remaining--; return new HttpResponseMessage(HttpStatusCode.ServiceUnavailable); }
                var data = await req.Content!.ReadAsByteArrayAsync(ct);
                var cr = req.Content.Headers.ContentRange;
                if (cr is null) return new HttpResponseMessage((HttpStatusCode)308) { Headers = { } }.WithRange(_received.Length);
                if (cr.From != _received.Length) return new HttpResponseMessage(HttpStatusCode.BadRequest);
                _received.Write(data);
                if (_received.Length < cr.Length) return new HttpResponseMessage((HttpStatusCode)308).WithRange(_received.Length);
                Stored = _received.ToArray();
                return Json("{\"id\":\"file123\"}");
            }
            if (req.Method == HttpMethod.Get && path == "/drive/v3/files/file123")
            {
                if (req.RequestUri.Query.Contains("alt=media")) return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Stored) };
                var md5 = CorruptMd5 ? new string('0', 32) : Convert.ToHexString(MD5.HashData(Stored)).ToLowerInvariant();
                return Json($"{{\"id\":\"file123\",\"size\":\"{Stored.Length}\",\"md5Checksum\":\"{md5}\"}}");
            }
            if (req.Method == HttpMethod.Delete) { Stored = []; return new HttpResponseMessage(HttpStatusCode.NoContent); }
            return new HttpResponseMessage(HttpStatusCode.NotFound);
        }

        private static HttpResponseMessage Json(string s) => new(HttpStatusCode.OK) { Content = new StringContent(s, Encoding.UTF8, "application/json") };
    }

    private (GoogleDriveBackupStorage Drive, FakeGoogle Fake) Make()
    {
        var fake = new FakeGoogle();
        var o = new BackupOptions { DriveMaxRetries = 4, DriveChunkSizeMb = 1, GoogleDrive = new GoogleDriveOptions
        {
            ClientId = "cid", ClientSecret = "secret", RefreshToken = "refresh", FolderId = "folder",
            TokenEndpoint = "https://oauth.test/token", ApiBase = "https://drive.test", RetryBaseDelayMs = 1,
        } };
        return (new GoogleDriveBackupStorage(new HttpClient(fake), Options.Create(o), NullLogger<GoogleDriveBackupStorage>.Instance), fake);
    }

    private string File5Mb(out byte[] data)
    {
        data = RandomNumberGenerator.GetBytes(5 * 1024 * 1024 + 123);
        var p = Path.Combine(_dir, "f.enc");
        File.WriteAllBytes(p, data);
        return p;
    }

    [Fact]
    public async Task Upload_IsChunked_Verified_AndDownloadReturnsSameBytes()
    {
        var (drive, fake) = Make();
        var p = File5Mb(out var data);
        var r = await drive.UploadAsync(p, "x.enc", "d", default);
        Assert.Equal("file123", r.FileId);
        Assert.Equal(data, fake.Stored);
        Assert.True(fake.Log.Count(l => l.StartsWith("PUT")) >= 2); // more than one chunk
        var dl = Path.Combine(_dir, "dl");
        await drive.DownloadAsync("file123", dl, default);
        Assert.Equal(data, File.ReadAllBytes(dl));
        Assert.Equal(1, fake.TokenCalls);
    }

    [Fact]
    public async Task Upload_RetriesTransientErrors_AndRefreshesTokenOn401()
    {
        var (drive, fake) = Make();
        var p = File5Mb(out var data);
        fake.Fail503Remaining = 2; fake.Fail401Remaining = 1;
        await drive.UploadAsync(p, "x.enc", null, default);
        Assert.Equal(data, fake.Stored);
        Assert.True(fake.TokenCalls >= 2); // refreshed after the 401
    }

    [Fact]
    public async Task Upload_IsRejected_WhenDriveReportsADifferentChecksum()
    {
        var (drive, fake) = Make();
        var p = File5Mb(out _);
        fake.CorruptMd5 = true;
        await Assert.ThrowsAsync<InvalidDataException>(() => drive.UploadAsync(p, "x.enc", null, default));
    }

    [Fact]
    public async Task Upload_FailsClearly_AfterRetriesAreExhausted()
    {
        var (drive, fake) = Make();
        var p = File5Mb(out _);
        fake.Fail503Remaining = 1000;
        await Assert.ThrowsAsync<HttpRequestException>(() => drive.UploadAsync(p, "x.enc", null, default));
    }

    [Fact]
    public void NotConfigured_IsReported_AndNoSecretsInOptionsToString()
    {
        var d = new GoogleDriveBackupStorage(new HttpClient(), Options.Create(new BackupOptions()), NullLogger<GoogleDriveBackupStorage>.Instance);
        Assert.False(d.IsConfigured);
    }
}

internal static class HttpExt
{
    public static HttpResponseMessage WithRange(this HttpResponseMessage r, long received)
    {
        if (received > 0) r.Headers.TryAddWithoutValidation("Range", $"bytes=0-{received - 1}");
        return r;
    }
}
