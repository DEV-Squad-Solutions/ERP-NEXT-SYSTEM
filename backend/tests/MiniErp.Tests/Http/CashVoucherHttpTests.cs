using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

public sealed class CashVoucherHttpTests(ITestOutputHelper output)
{
    private static object V(string dir, decimal amount, int cashbox = 4, int? partner = 39, string date = "2026-11-10") => new
    {
        voucherDate = date, direction = dir, cashboxId = cashbox, amount, description = "QA",
        businessPartnerId = partner,
    };

    private static async Task<JsonElement> Json(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement.Clone();

    private static async Task<decimal> BoxBalance(HttpClient c, int id) =>
        (await c.GetFromJsonAsync<JsonElement>("/api/v1/Cashboxes/select")).EnumerateArray().First(x => x.GetProperty("id").GetInt32() == id).GetProperty("currentBalance").GetDecimal();

    private static async Task<decimal> PartnerBalance(HttpClient c, int partner)
    {
        var sum = (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Statements/partner?businessPartnerId={partner}")).GetProperty("summary");
        var amount = sum.GetProperty("closingBalanceAmount").GetDecimal();
        var text = sum.GetProperty("closingBalanceDescription").GetString() ?? "";
        return text.Contains("له") ? amount : text.Contains("عليه") ? -amount : 0m;
    }

    private static object Post(JsonElement draft, string dir, decimal amount, int partner, int? type = null) => new
    {
        voucherDate = "2026-11-10", direction = dir, cashboxId = 4, cashMovementTypeId = type, employeeId = (int?)null,
        businessPartnerId = (int?)partner, driverId = (int?)null, driverTripId = (int?)null, externalPartyName = (string?)null, amount,
        description = "QA", rowVersion = draft.GetProperty("rowVersion").GetString(),
    };

    private static async Task<int> Total(HttpClient c) =>
        (await c.GetFromJsonAsync<JsonElement>("/api/v1/CashVouchers?pageSize=1")).GetProperty("totalCount").GetInt32();

    [Fact]
    public async Task Receipt_and_payment_over_http_move_cashbox_and_partner_balances_and_bad_requests_change_nothing()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var box0 = await BoxBalance(admin, 4);
        var partner0 = await PartnerBalance(admin, 39);
        var count0 = await Total(admin);

        // A new voucher is a draft: no effect on the cashbox or the partner yet.
        var create = await admin.PostAsJsonAsync("/api/v1/CashVouchers", V("Receipt", 200));
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var draft = await Json(create);
        Assert.True(draft.GetProperty("isDraft").GetBoolean());
        Assert.Equal(200m, draft.GetProperty("amount").GetDecimal());
        Assert.Equal(box0, await BoxBalance(admin, 4));
        Assert.Equal(partner0, await PartnerBalance(admin, 39));
        var id = draft.GetProperty("id").GetInt32();

        // Posting it (full update) adds 200 to the cashbox and to the partner's balance.
        var posted = await admin.PutAsJsonAsync($"/api/v1/CashVouchers/{id}", Post(draft, "Receipt", 200, 39));
        Assert.Equal(HttpStatusCode.OK, posted.StatusCode);
        Assert.False((await Json(posted)).GetProperty("isDraft").GetBoolean());
        Assert.Equal(box0 + 200m, await BoxBalance(admin, 4));
        Assert.Equal(partner0 + 200m, await PartnerBalance(admin, 39));

        // Supplier payment of 50 with the seeded partner-settlement type: cashbox and partner both go down by 50.
        var d2 = await Json(await admin.PostAsJsonAsync("/api/v1/CashVouchers", V("Payment", 50)));
        var p2 = await admin.PutAsJsonAsync($"/api/v1/CashVouchers/{d2.GetProperty("id").GetInt32()}", Post(d2, "Payment", 50, 39, 14));
        Assert.Equal(HttpStatusCode.OK, p2.StatusCode);
        Assert.Equal(box0 + 150m, await BoxBalance(admin, 4));
        Assert.Equal(partner0 + 150m, await PartnerBalance(admin, 39));

        // Bad creates are refused and nothing is stored.
        var count1 = await Total(admin);
        var bad = new (string Name, object Body)[]
        {
            ("zero amount", V("Receipt", 0)),
            ("negative amount", V("Receipt", -5)),
            ("unknown cashbox", V("Receipt", 10, cashbox: 999999)),
            ("unknown direction", new { voucherDate = "2026-11-10", direction = "Sideways", cashboxId = 4, amount = 10m }),
            ("bad date", new { voucherDate = "2026-13-45", direction = "Receipt", cashboxId = 4, amount = 10m }),
        };
        foreach (var (name, body) in bad)
        {
            var r = await admin.PostAsJsonAsync("/api/v1/CashVouchers", body);
            output.WriteLine($"## {name} -> {(int)r.StatusCode}");
            Assert.True(r.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.Conflict or HttpStatusCode.Forbidden, $"{name} -> {(int)r.StatusCode}");
        }
        Assert.Equal(count1, await Total(admin));
        Assert.Equal(box0 + 150m, await BoxBalance(admin, 4));

        // Posting with a non-existent partner is refused and the voucher stays a draft with no effect.
        var d3 = await Json(await admin.PostAsJsonAsync("/api/v1/CashVouchers", V("Receipt", 30)));
        var badPost = await admin.PutAsJsonAsync($"/api/v1/CashVouchers/{d3.GetProperty("id").GetInt32()}", Post(d3, "Receipt", 30, 999999));
        output.WriteLine($"## post with unknown partner -> {(int)badPost.StatusCode}");
        Assert.True(badPost.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound);
        Assert.Equal(box0 + 150m, await BoxBalance(admin, 4));

        // Roles.
        foreach (var u in new[] { "sales1", "cashier1" })
            Assert.Equal(HttpStatusCode.Forbidden, (await (await host.ClientForAsync(u)).PostAsJsonAsync("/api/v1/CashVouchers", V("Receipt", 1))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await host.CreateClient().PostAsJsonAsync("/api/v1/CashVouchers", V("Receipt", 1))).StatusCode);

        // Deleting the posted receipt takes its 200 back from both balances.
        var del = await admin.DeleteAsync($"/api/v1/CashVouchers/{id}");
        Assert.True(del.StatusCode is HttpStatusCode.NoContent or HttpStatusCode.OK, $"delete -> {(int)del.StatusCode}");
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/v1/CashVouchers/{id}")).StatusCode);
        Assert.Equal(box0 - 50m, await BoxBalance(admin, 4));
        Assert.Equal(partner0 - 50m, await PartnerBalance(admin, 39));
        Assert.True(count0 < await Total(admin));
    }
}
