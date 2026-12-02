using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

public sealed class AiReportsHttpTests(ITestOutputHelper output)
{
    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public int Calls { get; private set; }
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Calls++;
            return Task.FromResult(respond(request));
        }
    }

    private sealed class StubFactory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
    }

    /// <summary>A derived host starts with its own startup status; mark it ready like ApiHost.CreateAsync does.</summary>
    private static HttpClient Ready(Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> f)
    {
        var status = f.Services.GetRequiredService<MiniErp.Api.Startup.StartupDatabaseStatus>();
        typeof(MiniErp.Api.Startup.StartupDatabaseStatus).GetMethod("MarkReady", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance)!.Invoke(status, null);
        return f.CreateClient();
    }

    private static async Task<HttpClient> LoginAsync(HttpClient client)
    {
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new { userName = "manager1", password = ApiHost.Password });
        login.EnsureSuccessStatusCode();
        var body = await login.Content.ReadFromJsonAsync<JsonElement>();
        var token = body.GetProperty("accessToken").ValueKind == JsonValueKind.String ? body.GetProperty("accessToken").GetString() : null;
        if (token is null)
        {
            var sel = await client.PostAsJsonAsync("/api/v1/auth/select-company", new
            {
                selectionToken = body.GetProperty("selectionToken").GetString(),
                companyId = body.GetProperty("companies")[0].GetProperty("id").GetInt32(),
            });
            sel.EnsureSuccessStatusCode();
            token = (await sel.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("accessToken").GetString();
        }
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private static HttpResponseMessage Json(HttpStatusCode code, string body) =>
        new(code) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task NoKeyConfigured_ReturnsBasicSummary_AndNeverCallsOut_AndRequiresLogin()
    {
        await using var host = await ApiHost.CreateAsync(output);
        Assert.Equal(HttpStatusCode.Unauthorized, (await host.CreateClient().GetAsync("/api/v1/aireports/dashboard-summary")).StatusCode);
        var handler = new StubHandler(_ => Json(HttpStatusCode.OK, "{}"));
        await using var scoped = host.WithWebHostBuilder(b => b.ConfigureServices(s => s.Replace(ServiceDescriptor.Singleton<IHttpClientFactory>(new StubFactory(handler)))));
        var c = await LoginAsync(Ready(scoped));
        var res = await c.GetAsync("/api/v1/aireports/dashboard-summary");
        var json = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal("basic", json.GetProperty("source").GetString());
        Assert.False(string.IsNullOrWhiteSpace(json.GetProperty("narrative").GetString()));
        Assert.Equal(0, handler.Calls);
    }

    [Fact]
    public async Task GeminiKey_UsesAiWording_AndFallsBackToBasicWhenProviderFails()
    {
        await using var host = await ApiHost.CreateAsync(output);
        var ok = new StubHandler(_ => Json(HttpStatusCode.OK,
            "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"{\\\"narrative\\\":\\\"ملخص تجريبي\\\",\\\"highlights\\\":[\\\"a\\\"],\\\"actions\\\":[\\\"b\\\"]}\"}]}}]}"));
        await using (var aiHost = host.WithWebHostBuilder(b =>
        {
            b.UseSetting("Ai:Gemini:ApiKey", "test-key");
            b.ConfigureServices(s => s.Replace(ServiceDescriptor.Singleton<IHttpClientFactory>(new StubFactory(ok))));
        }))
        {
            var c = await LoginAsync(Ready(aiHost));
            var json = await (await c.GetAsync("/api/v1/aireports/dashboard-summary")).Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("ai", json.GetProperty("source").GetString());
            Assert.Equal("Gemini", json.GetProperty("provider").GetString());
            Assert.Equal("ملخص تجريبي", json.GetProperty("narrative").GetString());
            Assert.Equal(1, ok.Calls);
        }

        var bad = new StubHandler(_ => Json(HttpStatusCode.InternalServerError, "{}"));
        await using var failHost = host.WithWebHostBuilder(b =>
        {
            b.UseSetting("Ai:Gemini:ApiKey", "test-key");
            b.ConfigureServices(s => s.Replace(ServiceDescriptor.Singleton<IHttpClientFactory>(new StubFactory(bad))));
        });
        var c2 = await LoginAsync(Ready(failHost));
        var res = await c2.GetAsync("/api/v1/aireports/dashboard-summary");
        var fallback = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal("basic", fallback.GetProperty("source").GetString());
        Assert.Equal(1, bad.Calls);
    }
}
