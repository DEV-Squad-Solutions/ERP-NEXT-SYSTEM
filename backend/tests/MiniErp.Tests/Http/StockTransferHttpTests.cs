using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

public sealed class StockTransferHttpTests(ITestOutputHelper output)
{
    private static object Purchase(int item, decimal qty, decimal price) => new
    {
        invoiceNumber = "QA-T-" + Guid.NewGuid().ToString("N")[..6], invoiceType = "Purchase", itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = 39, discountAmount = 0m, paidAmount = 0m,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, usesExternalDriver = false,
        lines = new[] { new { itemId = (int?)item, price, quantity = (decimal?)qty } }, containerLines = Array.Empty<object>(),
    };

    private static object Transfer(int from, int to, int item, decimal qty, string date = "2026-11-11") => new
    {
        transferDate = date, sourceStoreId = from, destinationStoreId = to, notes = "QA",
        lines = new[] { new { itemId = item, quantity = qty, notes = (string?)null } },
    };

    private static async Task<decimal> Stock(HttpClient c, int store, int item)
    {
        var j = await c.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices/item-balance?storeId={store}&itemId={item}&asOfDate=2026-11-30");
        return j.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.Number && p.Name == "balance").Select(p => p.Value.GetDecimal()).First();
    }

    private static async Task<int> Count(HttpClient c) =>
        (await c.GetFromJsonAsync<JsonElement>("/api/v1/StockTransfers?pageSize=1")).GetProperty("totalCount").GetInt32();

    [Fact]
    public async Task Stock_transfer_over_http_moves_quantity_and_cost_and_bad_requests_change_nothing()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Purchase(10, 10, 5))).StatusCode);
        var src0 = await Stock(admin, 5, 10);
        var dst0 = await Stock(admin, 6, 10);
        var count0 = await Count(admin);

        // Transfer 4: source down, destination up, unit cost carried over (total cost 20).
        var ok = await admin.PostAsJsonAsync("/api/v1/StockTransfers", Transfer(5, 6, 10, 4));
        Assert.Equal(HttpStatusCode.Created, ok.StatusCode);
        var j = JsonDocument.Parse(await ok.Content.ReadAsStringAsync()).RootElement.Clone();
        var line = j.GetProperty("lines")[0];
        Assert.Equal(4m, line.GetProperty("quantity").GetDecimal());
        Assert.Equal(5m, line.GetProperty("sourceUnitCost").GetDecimal());
        Assert.Equal(20m, line.GetProperty("sourceTotalCost").GetDecimal());
        Assert.Equal(20m, line.GetProperty("destinationTotalCost").GetDecimal());
        Assert.Equal(src0 - 4m, await Stock(admin, 5, 10));
        Assert.Equal(dst0 + 4m, await Stock(admin, 6, 10));
        Assert.Equal(count0 + 1, await Count(admin));
        var id = j.GetProperty("id").GetInt32();

        // Bad transfers are refused and change neither stock nor the number of transfers.
        var bad = new (string Name, object Body)[]
        {
            ("same store", Transfer(5, 5, 10, 1)),
            ("zero quantity", Transfer(5, 6, 10, 0)),
            ("negative quantity", Transfer(5, 6, 10, -2)),
            ("more than the source holds", Transfer(5, 6, 10, 100)),
            ("unknown item", Transfer(5, 6, 999999, 1)),
            ("unknown destination", Transfer(5, 999999, 10, 1)),
        };
        var src1 = await Stock(admin, 5, 10);
        var dst1 = await Stock(admin, 6, 10);
        var count1 = await Count(admin);
        foreach (var (name, body) in bad)
        {
            var r = await admin.PostAsJsonAsync("/api/v1/StockTransfers", body);
            output.WriteLine($"## {name} -> {(int)r.StatusCode}");
            Assert.True(r.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.Conflict, $"{name} -> {(int)r.StatusCode}");
        }
        Assert.Equal(src1, await Stock(admin, 5, 10));
        Assert.Equal(dst1, await Stock(admin, 6, 10));
        Assert.Equal(count1, await Count(admin));

        // Roles.
        foreach (var u in new[] { "sales1", "cashier1" })
            Assert.Equal(HttpStatusCode.Forbidden, (await (await host.ClientForAsync(u)).PostAsJsonAsync("/api/v1/StockTransfers", Transfer(5, 6, 10, 1))).StatusCode);

        // Delete puts the stock back.
        var del = await admin.DeleteAsync($"/api/v1/StockTransfers/{id}");
        output.WriteLine($"## delete -> {(int)del.StatusCode}");
        Assert.True(del.StatusCode is HttpStatusCode.NoContent or HttpStatusCode.OK, $"delete -> {(int)del.StatusCode}");
        Assert.Equal(src0, await Stock(admin, 5, 10));
        Assert.Equal(dst0, await Stock(admin, 6, 10));
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/v1/StockTransfers/{id}")).StatusCode);
    }
}
