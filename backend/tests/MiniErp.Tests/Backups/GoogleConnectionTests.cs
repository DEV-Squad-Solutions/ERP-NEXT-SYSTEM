using System.Net;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class GoogleConnectionTests
{
    private sealed class FakeGoogle : HttpMessageHandler
    {
        public bool GiveRefresh = true; public bool TokenFails;
        public List<string> Calls = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct)
        {
            var path = req.RequestUri!.AbsolutePath;
            Calls.Add(req.Method + " " + path);
            if (path == "/token")
            {
                if (TokenFails) return Task.FromResult(new HttpResponseMessage(HttpStatusCode.BadRequest));
                var body = req.Content!.ReadAsStringAsync().Result;
                Assert.Contains("grant_type=authorization_code", body);
                Assert.Contains("code=the-code", body);
                var payload = Convert.ToBase64String(Encoding.UTF8.GetBytes("{\"email\":\"owner@example.com\"}")).TrimEnd('=').Replace('+', '-').Replace('/', '_');
                var json = $"{{\"access_token\":\"AT\",{(GiveRefresh ? "\"refresh_token\":\"RT-SECRET\"," : "")}\"expires_in\":3600,\"id_token\":\"h.{payload}.s\"}}";
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
            }
            if (path == "/drive/v3/files" && req.Method == HttpMethod.Post)
            {
                Assert.Equal("Bearer", req.Headers.Authorization!.Scheme);
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("{\"id\":\"folder-1\"}", Encoding.UTF8, "application/json") });
            }
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        }
    }

    private sealed class Factory(HttpMessageHandler h) : IHttpClientFactory { public HttpClient CreateClient(string name) => new(h, false); }

    private static (GoogleConnectionService Svc, GoogleDriveCredentialProvider Creds, FakeGoogle Fake, BackupHarness H, MiniErp.Infrastructure.Persistence.ApplicationDbContext Db) Make()
    {
        var h = new BackupHarness();
        var db = h.NewContext();
        var fake = new FakeGoogle();
        var dp = new EphemeralDataProtectionProvider();
        var sp = new ServiceCollection().AddSingleton(_ => h.NewContext()).BuildServiceProvider();
        var creds = new GoogleDriveCredentialProvider(sp.GetRequiredService<IServiceScopeFactory>(), dp);
        var o = new BackupOptions { GoogleDrive = new GoogleDriveOptions { TokenEndpoint = "https://oauth.test/token", ApiBase = "https://drive.test", AuthEndpoint = "https://accounts.test/auth" } };
        return (new GoogleConnectionService(db, new Factory(fake), dp, creds, Options.Create(o), new TestUser("Admin"), h.Clock), creds, fake, h, db);
    }

    private const string Redir = "https://api.test/api/v1/backups/google/callback";

    [Fact]
    public async Task FullFlow_StoresProtectedSecrets_CreatesFolder_AndStateIsOneTime()
    {
        var (svc, creds, fake, h, db) = Make();
        using var _ = h;
        Assert.True((await svc.SaveClientAsync(new("client-id-123456", "client-secret-xyz"), Redir)).IsSuccess);
        var begin = await svc.BeginAsync(new("https://app.test/dashboard/backups"), Redir);
        Assert.True(begin.IsSuccess);
        var url = begin.Value.AuthUrl;
        Assert.StartsWith("https://accounts.test/auth?", url);
        Assert.Contains("access_type=offline", url);
        Assert.Contains("prompt=consent", url);
        Assert.Contains("client_id=client-id-123456", url);
        Assert.Contains(Uri.EscapeDataString(Redir), url);
        Assert.DoesNotContain("client-secret-xyz", url);
        var state = (await db.Set<BackupGoogleConnection>().AsNoTracking().FirstAsync()).PendingState!;

        var bad = await svc.CompleteAsync("the-code", "wrong-state", null, Redir);
        Assert.False(bad.Success);
        Assert.Empty(fake.Calls);

        var ok = await svc.CompleteAsync("the-code", state, null, Redir);
        Assert.True(ok.Success);
        Assert.Equal("https://app.test/dashboard/backups", ok.ReturnUrl);

        var row = await db.Set<BackupGoogleConnection>().AsNoTracking().FirstAsync();
        Assert.Equal("folder-1", row.FolderId);
        Assert.Equal("owner@example.com", row.AccountEmail);
        Assert.DoesNotContain("RT-SECRET", row.ProtectedRefreshToken);
        Assert.DoesNotContain("client-secret-xyz", row.ProtectedClientSecret);
        Assert.Null(row.PendingState);

        var c = creds.Get();
        Assert.NotNull(c);
        Assert.Equal("RT-SECRET", c!.RefreshToken);
        Assert.Equal("client-secret-xyz", c.ClientSecret);

        var again = await svc.CompleteAsync("the-code", state, null, Redir);
        Assert.False(again.Success);
        var status = (await svc.GetStatusAsync(Redir)).Value;
        Assert.True(status.Connected);
        Assert.DoesNotContain("RT-SECRET", System.Text.Json.JsonSerializer.Serialize(status));
    }

    [Fact]
    public async Task NoRefreshToken_Denied_ExpiredState_AndDisconnect()
    {
        var (svc, creds, fake, h, db) = Make();
        using var _ = h;
        await svc.SaveClientAsync(new("client-id-123456", "client-secret-xyz"), Redir);
        await svc.BeginAsync(new("https://app.test/x"), Redir);
        var st = (await db.Set<BackupGoogleConnection>().AsNoTracking().FirstAsync()).PendingState!;
        fake.GiveRefresh = false;
        var r = await svc.CompleteAsync("the-code", st, null, Redir);
        Assert.False(r.Success); Assert.Equal("norefresh", r.Reason);
        Assert.Null(creds.Get());

        await svc.BeginAsync(new("https://app.test/x"), Redir);
        st = (await db.Set<BackupGoogleConnection>().AsNoTracking().FirstAsync()).PendingState!;
        var denied = await svc.CompleteAsync(null, st, "access_denied", Redir);
        Assert.False(denied.Success); Assert.Equal("denied", denied.Reason);

        await svc.BeginAsync(new("https://app.test/x"), Redir);
        st = (await db.Set<BackupGoogleConnection>().AsNoTracking().FirstAsync()).PendingState!;
        h.Clock.Now = h.Clock.Now.AddMinutes(11);
        Assert.False((await svc.CompleteAsync("the-code", st, null, Redir)).Success);

        fake.GiveRefresh = true;
        await svc.BeginAsync(new("https://app.test/x"), Redir);
        st = (await db.Set<BackupGoogleConnection>().AsNoTracking().FirstAsync()).PendingState!;
        Assert.True((await svc.CompleteAsync("the-code", st, null, Redir)).Success);
        creds.Invalidate();
        Assert.NotNull(creds.Get());
        Assert.False((await svc.DisconnectAsync(Redir)).Value.Connected);
        Assert.Null(creds.Get());
    }

    [Fact]
    public async Task Validation_BadClient_BadReturnUrl_NoClientYet()
    {
        var (svc, _, _, h, _) = Make();
        using var _h = h;
        Assert.True((await svc.BeginAsync(new("https://app.test/x"), Redir)).IsFailure);
        Assert.True((await svc.SaveClientAsync(new("short", "client-secret-xyz"), Redir)).IsFailure);
        Assert.True((await svc.SaveClientAsync(new("client-id-123456", "has space in it"), Redir)).IsFailure);
        await svc.SaveClientAsync(new("client-id-123456", "client-secret-xyz"), Redir);
        Assert.True((await svc.BeginAsync(new("javascript:alert(1)"), Redir)).IsFailure);
        Assert.True((await svc.BeginAsync(new("/relative"), Redir)).IsFailure);
    }

    [Fact]
    public void DriveStorage_UsesSavedConnection_WhenServerConfigIsEmpty()
    {
        var saved = new FixedCreds(new GoogleDriveCredentials("cid", "sec", "rt", "folder"));
        var d = new GoogleDriveBackupStorage(new HttpClient(), Options.Create(new BackupOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<GoogleDriveBackupStorage>.Instance, saved);
        Assert.True(d.IsConfigured);
        var none = new GoogleDriveBackupStorage(new HttpClient(), Options.Create(new BackupOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<GoogleDriveBackupStorage>.Instance, new FixedCreds(null));
        Assert.False(none.IsConfigured);
    }

    private sealed class FixedCreds(GoogleDriveCredentials? c) : IGoogleDriveCredentialProvider { public GoogleDriveCredentials? Get() => c; public void Invalidate() { } }
}
