using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>User, company-assignment and permission changes are dangerous: they require step-up too.</summary>
public sealed class StepUpUsersHttpTests(ITestOutputHelper output)
{
    private const string StepUpHeader = "X-Step-Up-Confirmation";

    private static async Task<string> StepUpToken(HttpClient admin, string action, string? targetId)
    {
        var confirm = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "manager1",
            password = ApiHost.Password,
            action,
            targetId,
        });
        Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
        var body = await confirm.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("confirmationToken").GetString()!;
    }

    private static HttpRequestMessage WithToken(HttpRequestMessage request, string? token)
    {
        if (token is not null) request.Headers.Add(StepUpHeader, token);
        return request;
    }

    [Fact]
    public async Task UserAndPermissionChanges_RequireStepUp()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 1);
        var admin = await host.ClientForAsync("manager1");
        var target = Guid.NewGuid();

        var userBody = new
        {
            userName = "stepup-user",
            email = "stepup-user@example.com",
            firstName = "Step",
            lastName = "Up",
            phoneNumber = (string?)null,
            roles = new[] { "User" },
            companyIds = new[] { 1 },
        };

        // No token: every dangerous user/permission change is refused with the step-up code.
        var attempts = new Func<Task<HttpResponseMessage>>[]
        {
            () => admin.PostAsJsonAsync("/api/v1/Users", new
            {
                userBody.userName,
                userBody.email,
                userBody.firstName,
                userBody.lastName,
                userBody.phoneNumber,
                password = "Passw0rd!x",
                userBody.roles,
                userBody.companyIds,
            }),
            () => admin.PutAsJsonAsync($"/api/v1/Users/{target}", userBody),
            () => admin.PutAsJsonAsync($"/api/v1/Users/{target}/companies", new { companyIds = new[] { 1 } }),
            () => admin.DeleteAsync($"/api/v1/Users/{target}"),
            () => admin.PostAsync($"/api/v1/Users/{target}/send-reset-link", null),
            () => admin.PutAsJsonAsync($"/api/v1/UserPermissions/users/{target}", new { permissions = Array.Empty<string>() }),
            () => admin.PutAsJsonAsync($"/api/v1/ScreenAccess/users/{target}", new { hiddenScreens = Array.Empty<string>() }),
            () => admin.PutAsJsonAsync($"/api/v1/Users/{target}/cashbox-permissions", new
            {
                allCashboxes = true,
                revision = Guid.Empty,
                permissions = Array.Empty<object>(),
            }),
        };
        foreach (var attempt in attempts)
        {
            var response = await attempt();
            var text = await response.Content.ReadAsStringAsync();
            output.WriteLine($"{response.RequestMessage?.Method} {response.RequestMessage?.RequestUri} -> {(int)response.StatusCode}");
            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Contains("StepUpRequired", text);
        }

        // A token bound to users.delete and this user passes the guard (404: no such user).
        var deleteToken = await StepUpToken(admin, "users.delete", target.ToString());
        var deleteRequest = WithToken(new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/Users/{target}"), deleteToken);
        var deleteResponse = await admin.SendAsync(deleteRequest);
        Assert.Equal(HttpStatusCode.NotFound, deleteResponse.StatusCode);

        // A token bound to another action does not unlock this one.
        var otherToken = await StepUpToken(admin, "user-permissions.set", target.ToString());
        var wrongAction = WithToken(new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/Users/{target}"), otherToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.SendAsync(wrongAction)).StatusCode);

        // The userId route value binds the token target on the permission endpoints.
        var permissionRequest = WithToken(
            new HttpRequestMessage(HttpMethod.Put, $"/api/v1/UserPermissions/users/{target}")
            {
                Content = JsonContent.Create(new { permissions = Array.Empty<string>() }),
            },
            await StepUpToken(admin, "user-permissions.set", target.ToString()));
        var permissionResponse = await admin.SendAsync(permissionRequest);
        output.WriteLine("permissions with token -> " + (int)permissionResponse.StatusCode);
        Assert.NotEqual(HttpStatusCode.Forbidden, permissionResponse.StatusCode);
    }
}
