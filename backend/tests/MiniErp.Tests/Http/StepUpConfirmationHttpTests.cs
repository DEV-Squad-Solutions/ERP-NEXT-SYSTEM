using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>Dangerous actions require the signed-in admin to re-confirm with username and password (step-up).</summary>
public sealed class StepUpConfirmationHttpTests(ITestOutputHelper output)
{
    private const string StepUpHeader = "X-Step-Up-Confirmation";

    private async Task<int> CreateYear(HttpClient admin, string name, int startYear)
    {
        var create = await admin.PostAsJsonAsync("/api/v1/FiscalYears", new
        {
            name,
            startDate = $"{startYear}-01-01",
            endDate = $"{startYear}-12-31",
            isCurrent = false,
        });
        output.WriteLine("create " + (int)create.StatusCode + " " + await create.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var body = await create.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("id").GetInt32();
    }

    private static async Task<string> StepUpToken(HttpClient admin, string action, int targetId)
    {
        var confirm = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "manager1",
            password = ApiHost.Password,
            action,
            targetId = targetId.ToString(),
        });
        Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
        var body = await confirm.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("confirmationToken").GetString()!;
    }

    private static HttpRequestMessage WithToken(HttpMethod method, string url, string? token)
    {
        var request = new HttpRequestMessage(method, url);
        if (token is not null) request.Headers.Add(StepUpHeader, token);
        return request;
    }

    [Fact]
    public async Task DeleteAndRestore_RequireStepUp_AndTheTokenIsBoundToActionAndTarget()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 3);
        var admin = await host.ClientForAsync("manager1");
        var yearId = await CreateYear(admin, "SU-2031", 2031);

        // No token: refused with the step-up code.
        var bare = await admin.SendAsync(WithToken(HttpMethod.Delete, $"/api/v1/FiscalYears/{yearId}", null));
        Assert.Equal(HttpStatusCode.Forbidden, bare.StatusCode);
        Assert.Contains("StepUpRequired", await bare.Content.ReadAsStringAsync());

        // Wrong password and somebody else's username are rejected.
        var wrongPassword = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "manager1", password = "not-the-password", action = "fiscal-years.delete", targetId = yearId.ToString(),
        });
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPassword.StatusCode);
        var otherUser = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "someoneelse", password = ApiHost.Password, action = "fiscal-years.delete", targetId = yearId.ToString(),
        });
        Assert.Equal(HttpStatusCode.Unauthorized, otherUser.StatusCode);

        // Correct confirmation deletes the year; the data stays (soft delete).
        var deleteToken = await StepUpToken(admin, "fiscal-years.delete", yearId);
        var deleted = await admin.SendAsync(WithToken(HttpMethod.Delete, $"/api/v1/FiscalYears/{yearId}", deleteToken));
        output.WriteLine("delete " + (int)deleted.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        // A delete token does not authorize the restore of the same year, nor deleting another year.
        var restoreWithDeleteToken = await admin.SendAsync(WithToken(HttpMethod.Post, $"/api/v1/FiscalYears/{yearId}/restore", deleteToken));
        Assert.Equal(HttpStatusCode.Forbidden, restoreWithDeleteToken.StatusCode);
        var otherYearId = await CreateYear(admin, "SU-2032", 2032);
        var deleteOtherWithBoundToken = await admin.SendAsync(WithToken(HttpMethod.Delete, $"/api/v1/FiscalYears/{otherYearId}", deleteToken));
        Assert.Equal(HttpStatusCode.Forbidden, deleteOtherWithBoundToken.StatusCode);

        // Restore with its own confirmation brings the year back.
        var restoreToken = await StepUpToken(admin, "fiscal-years.restore", yearId);
        var restored = await admin.SendAsync(WithToken(HttpMethod.Post, $"/api/v1/FiscalYears/{yearId}/restore", restoreToken));
        output.WriteLine("restore " + (int)restored.StatusCode + " " + await restored.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, restored.StatusCode);

        var list = await admin.GetFromJsonAsync<JsonElement>("/api/v1/FiscalYears?pageSize=100");
        Assert.Contains(list.GetProperty("items").EnumerateArray(), item => item.GetProperty("id").GetInt32() == yearId);

        // The delete-review endpoint stays open without step-up (read-only guidance).
        var review = await admin.GetAsync($"/api/v1/FiscalYears/{yearId}/delete-review");
        Assert.Equal(HttpStatusCode.OK, review.StatusCode);
    }
}
