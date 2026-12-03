using System.Net.Http.Json;
using System.Text.Json;

namespace MiniErp.Tests.Http;

/// <summary>Bulk price change apply is guarded by step-up (invoice-price-changes.apply): get a token, then call apply with it.</summary>
internal static class PriceChangeTestHelper
{
    public static async Task<HttpResponseMessage> ApplyAsync(HttpClient admin, object body)
    {
        var confirm = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "manager1",
            password = ApiHost.Password,
            action = "invoice-price-changes.apply",
            targetId = (string?)null,
        });
        confirm.EnsureSuccessStatusCode();
        var token = (await confirm.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("confirmationToken").GetString()!;
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/InvoicePriceChanges/apply") { Content = JsonContent.Create(body) };
        request.Headers.Add("X-Step-Up-Confirmation", token);
        return await admin.SendAsync(request);
    }
}
