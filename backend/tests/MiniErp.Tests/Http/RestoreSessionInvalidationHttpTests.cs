using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.Backups;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>After a restore, access tokens and refresh tokens issued before it must be dead.</summary>
public sealed class RestoreSessionInvalidationHttpTests(ITestOutputHelper output)
{
    [Fact]
    public async Task InvalidateAll_KillsAccessTokenAndRefreshToken_ButPasswordsStillWork()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 1);
        var anon = host.CreateClient();
        var login = await anon.PostAsJsonAsync("/api/v1/auth/login", new { userName = "manager1", password = ApiHost.Password });
        login.EnsureSuccessStatusCode();
        var body = await login.Content.ReadFromJsonAsync<JsonElement>();
        var companyId = body.GetProperty("companies")[0].GetProperty("id").GetInt32();
        var sel = await anon.PostAsJsonAsync("/api/v1/auth/select-company",
            new { selectionToken = body.GetProperty("selectionToken").GetString(), companyId });
        sel.EnsureSuccessStatusCode();
        var tokens = await sel.Content.ReadFromJsonAsync<JsonElement>();
        var access = tokens.GetProperty("accessToken").GetString()!;
        var refresh = tokens.GetProperty("refreshToken").GetString()!;

        var client = host.CreateClient();
        client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", access);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/Backups/settings")).StatusCode);

        using (var scope = host.Services.CreateScope())
            await SessionInvalidator.InvalidateAllAsync(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(), default);

        // Old access token: rejected.
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/Backups/settings")).StatusCode);
        // Old refresh token: cannot mint a new session.
        var refreshed = await anon.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = refresh });
        output.WriteLine("refresh after invalidate -> " + (int)refreshed.StatusCode);
        Assert.False(refreshed.IsSuccessStatusCode);
        // The password itself is NOT reset by this step (documented limit): a fresh login still works.
        var again = await anon.PostAsJsonAsync("/api/v1/auth/login", new { userName = "manager1", password = ApiHost.Password });
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
    }
}
