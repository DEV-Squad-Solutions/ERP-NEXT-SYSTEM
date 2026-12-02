using System.Net;
using System.Security.Claims;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Api.Extensions;

namespace MiniErp.Tests.Http;

public sealed class RateLimitingTests
{
    private static async Task<HttpClient> StartAsync(int auth, int perUser, int perIp)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["RateLimiting:AuthPermitPerMinute"] = auth.ToString(),
            ["RateLimiting:GlobalPermitPerMinute"] = perUser.ToString(),
            ["RateLimiting:AnonymousPermitPerMinute"] = perIp.ToString(),
        }.Where(kv => !(kv.Key.Contains("Auth") && auth <= 0)).ToDictionary()).Build();
        builder.Services.AddApiRateLimiting(cfg);
        var app = builder.Build();
        // Stand-in for authentication: the X-User header becomes the signed-in user.
        app.Use((ctx, next) =>
        {
            if (ctx.Request.Headers.TryGetValue("X-User", out var u))
                ctx.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, u.ToString())], "test"));
            return next();
        });
        app.UseRateLimiter();
        app.MapGet("/api/v1/thing", () => "ok");
        app.MapPost("/api/v1/auth/login", () => "ok").RequireRateLimiting(RateLimitingExtensions.AuthPolicy);
        app.MapGet("/health/live", () => "ok");
        await app.StartAsync();
        return app.GetTestClient();
    }

    private static HttpRequestMessage Get(string path, string? user = null)
    {
        var r = new HttpRequestMessage(HttpMethod.Get, path);
        if (user is not null) r.Headers.Add("X-User", user);
        return r;
    }

    [Fact]
    public async Task User_IsLimited_With429_RetryAfter_AndArabicJson()
    {
        var c = await StartAsync(auth: 100, perUser: 5, perIp: 100);
        for (var i = 0; i < 5; i++) Assert.Equal(HttpStatusCode.OK, (await c.SendAsync(Get("/api/v1/thing", "u1"))).StatusCode);
        var rej = await c.SendAsync(Get("/api/v1/thing", "u1"));
        Assert.Equal(HttpStatusCode.TooManyRequests, rej.StatusCode);
        var retry = int.Parse(rej.Headers.GetValues("Retry-After").Single());
        Assert.InRange(retry, 1, 60);
        var body = await rej.Content.ReadAsStringAsync();
        Assert.Contains("Request.RateLimited", body);
        Assert.Contains("الطلبات", body);
    }

    [Fact]
    public async Task Users_HaveSeparateAllowances_EvenFromTheSameIp()
    {
        var c = await StartAsync(100, perUser: 3, perIp: 100);
        for (var i = 0; i < 3; i++) await c.SendAsync(Get("/api/v1/thing", "busy"));
        Assert.Equal(HttpStatusCode.TooManyRequests, (await c.SendAsync(Get("/api/v1/thing", "busy"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.SendAsync(Get("/api/v1/thing", "other"))).StatusCode);
    }

    [Fact]
    public async Task Anonymous_FallsBackToPerIpLimit()
    {
        var c = await StartAsync(100, perUser: 100, perIp: 2);
        Assert.Equal(HttpStatusCode.OK, (await c.SendAsync(Get("/api/v1/thing"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.SendAsync(Get("/api/v1/thing"))).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await c.SendAsync(Get("/api/v1/thing"))).StatusCode);
    }

    [Fact]
    public async Task AuthPolicy_IsStricterThanTheGeneralLimit()
    {
        var c = await StartAsync(auth: 3, perUser: 100, perIp: 100);
        for (var i = 0; i < 3; i++) Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/v1/auth/login", null)).StatusCode);
        var rej = await c.PostAsync("/api/v1/auth/login", null);
        Assert.Equal(HttpStatusCode.TooManyRequests, rej.StatusCode);
        Assert.True(rej.Headers.Contains("Retry-After"));
        Assert.Equal(HttpStatusCode.OK, (await c.SendAsync(Get("/api/v1/thing", "u1"))).StatusCode); // normal use is unaffected
    }

    [Fact]
    public async Task AuthPolicy_DefaultIs50PerMinute()
    {
        var c = await StartAsync(auth: 0, perUser: 1000, perIp: 1000); // no AuthPermitPerMinute configured
        for (var i = 0; i < 50; i++) Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/v1/auth/login", null)).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await c.PostAsync("/api/v1/auth/login", null)).StatusCode);
    }

    [Fact]
    public async Task Health_IsNeverLimited()
    {
        var c = await StartAsync(100, perUser: 1, perIp: 1);
        for (var i = 0; i < 10; i++) Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/health/live")).StatusCode);
    }
}
