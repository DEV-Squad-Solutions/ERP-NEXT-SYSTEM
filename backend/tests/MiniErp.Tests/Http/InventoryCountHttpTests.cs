using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

public sealed class InventoryCountHttpTests(ITestOutputHelper output)
{
    private static object Purchase(int item, decimal qty, decimal price) => new
    {
        invoiceNumber = "QA-C-" + Guid.NewGuid().ToString("N")[..6], invoiceType = "Purchase", itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = 39, discountAmount = 0m, paidAmount = 0m,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, usesExternalDriver = false,
        lines = new[] { new { itemId = (int?)item, price, quantity = (decimal?)qty } }, containerLines = Array.Empty<object>(),
    };

    private static async Task<decimal> Stock(HttpClient c, int store, int item) =>
        (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices/item-balance?storeId={store}&itemId={item}&asOfDate=2026-11-30")).GetProperty("balance").GetDecimal();

    private static async Task<JsonElement> Json(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement.Clone();

    private static object Upd(JsonElement count, int item, decimal? physical) => new
    {
        notes = "QA", rowVersion = count.GetProperty("rowVersion").GetString(),
        lines = count.GetProperty("lines").EnumerateArray()
            .Select(l => new { itemId = l.GetProperty("itemId").GetInt32(),
                physicalQuantity = l.GetProperty("itemId").GetInt32() == item ? physical
                    : l.GetProperty("systemQuantity").GetDecimal(),
                notes = (string?)null })
            .Concat(count.GetProperty("lines").EnumerateArray().Any(l => l.GetProperty("itemId").GetInt32() == item)
                ? Array.Empty<dynamic>() : new dynamic[] { new { itemId = item, physicalQuantity = physical, notes = (string?)null } }).ToArray(),
    };

    [Fact]
    public async Task Count_and_reconcile_over_http_adjusts_stock_and_bad_requests_change_nothing()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        await admin.PostAsJsonAsync("/api/v1/Invoices", Purchase(10, 10, 5));
        Assert.Equal(10m, await Stock(admin, 5, 10));

        // Create takes a snapshot of the store: item 10 has a system quantity of 10.
        var create = await admin.PostAsJsonAsync("/api/v1/InventoryCounts", new { storeId = 5, countDate = "2026-11-20", notes = "QA" });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var count = await Json(create);
        var id = count.GetProperty("id").GetInt32();
        var line = count.GetProperty("lines").EnumerateArray().First(l => l.GetProperty("itemId").GetInt32() == 10);
        Assert.Equal(10m, line.GetProperty("systemQuantity").GetDecimal());
        Assert.Equal(JsonValueKind.Null, line.GetProperty("physicalQuantity").ValueKind);

        // Bad updates are refused and leave the count unchanged.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/v1/InventoryCounts/{id}", Upd(count, 10, -1))).StatusCode);
        var unknown = await admin.PutAsJsonAsync($"/api/v1/InventoryCounts/{id}", Upd(count, 999999, 1));
        output.WriteLine($"## unknown item in count -> {(int)unknown.StatusCode}");
        Assert.True(unknown.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.Conflict);
        Assert.Equal(10m, await Stock(admin, 5, 10));

        // Count 8 physical: difference -2, stock not changed until reconcile.
        var upd = await admin.PutAsJsonAsync($"/api/v1/InventoryCounts/{id}", Upd(count, 10, 8));
        Assert.Equal(HttpStatusCode.OK, upd.StatusCode);
        var updated = await Json(upd);
        var l2 = updated.GetProperty("lines").EnumerateArray().First(l => l.GetProperty("itemId").GetInt32() == 10);
        Assert.Equal(8m, l2.GetProperty("physicalQuantity").GetDecimal());
        Assert.Equal(-2m, l2.GetProperty("difference").GetDecimal());
        Assert.Equal(10m, await Stock(admin, 5, 10));

        // Reconcile needs the row version; with it the stock becomes 8 and a decrease adjustment is recorded.
        var noRv = await admin.PostAsJsonAsync($"/api/v1/InventoryCounts/{id}/reconcile", new { });
        output.WriteLine($"## reconcile without rowVersion -> {(int)noRv.StatusCode}");
        Assert.True((int)noRv.StatusCode is >= 400 and < 500);
        Assert.Equal(10m, await Stock(admin, 5, 10));
        var rec = await admin.PostAsJsonAsync($"/api/v1/InventoryCounts/{id}/reconcile", new { rowVersion = updated.GetProperty("rowVersion").GetString() });
        output.WriteLine($"## reconcile -> {(int)rec.StatusCode}");
        Assert.Equal(HttpStatusCode.OK, rec.StatusCode);
        var done = await Json(rec);
        Assert.NotEqual(JsonValueKind.Null, done.GetProperty("decreaseAdjustmentId").ValueKind);
        Assert.NotEqual(JsonValueKind.Null, done.GetProperty("reconciledAt").ValueKind);
        Assert.Equal(8m, await Stock(admin, 5, 10));

        // A reconciled count cannot be reconciled or edited again, and the stock stays at 8.
        var again = await admin.PostAsJsonAsync($"/api/v1/InventoryCounts/{id}/reconcile", new { rowVersion = done.GetProperty("rowVersion").GetString() });
        output.WriteLine($"## reconcile twice -> {(int)again.StatusCode}");
        Assert.True(again.StatusCode is HttpStatusCode.Conflict or HttpStatusCode.BadRequest);
        var edit = await admin.PutAsJsonAsync($"/api/v1/InventoryCounts/{id}", Upd(done, 10, 9));
        output.WriteLine($"## edit after reconcile -> {(int)edit.StatusCode}");
        Assert.True(edit.StatusCode is HttpStatusCode.Conflict or HttpStatusCode.BadRequest);
        Assert.Equal(8m, await Stock(admin, 5, 10));

        // Roles and input.
        foreach (var u in new[] { "sales1", "cashier1" })
            Assert.Equal(HttpStatusCode.Forbidden, (await (await host.ClientForAsync(u)).PostAsJsonAsync("/api/v1/InventoryCounts", new { storeId = 5, countDate = "2026-11-21" })).StatusCode);
        Assert.True((int)(await admin.PostAsJsonAsync("/api/v1/InventoryCounts", new { storeId = 999999, countDate = "2026-11-21" })).StatusCode is 400 or 404);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/v1/InventoryCounts", new { storeId = 5, countDate = "not-a-date" })).StatusCode);
    }
}
