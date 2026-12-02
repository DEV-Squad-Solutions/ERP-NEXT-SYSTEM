using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>Reported: after changing item prices, the customer's account did not change. Checks the whole chain over HTTP.</summary>
public sealed class PriceChangeCustomerAccountHttpTests(ITestOutputHelper output)
{
    private static object Inv(string number, string type, int itemId, decimal qty, decimal price, decimal paid = 0, int partnerId = 39) => new
    {
        invoiceNumber = number, invoiceType = type, itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = partnerId, partnerInvoiceNo = (string?)null,
        cashboxId = (int?)null, exchangeRate = (decimal?)null, cashboxExchangeRate = (decimal?)null,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, containerStoreId = (int?)null, countryId = (int?)null, driverId = (int?)null,
        actualDriverName = (string?)null, usesExternalDriver = false, externalDriverName = (string?)null, vehicleNumber = (string?)null,
        exportInvoiceCode = (string?)null, discountAmount = 0m, paidAmount = paid, notes = "QA",
        lines = new[] { new { itemId = (int?)itemId, count = (int?)null, weight = (decimal?)null, price, notes = (string?)null, quantity = (decimal?)qty } },
        containerLines = Array.Empty<object>(),
    };

    private static async Task<decimal> Balance(HttpClient c, int partner)
    {
        var sum = (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Statements/partner?businessPartnerId={partner}")).GetProperty("summary");
        var amount = sum.GetProperty("closingBalanceAmount").GetDecimal();
        var text = sum.GetProperty("closingBalanceDescription").GetString() ?? "";
        return text.Contains("له") ? amount : text.Contains("عليه") ? -amount : 0m;
    }

    private static object Change(decimal price, int expected, bool includePosted = false) => new
    {
        items = new[] { new { itemId = 10, newPrice = price } },
        fromDate = "2026-11-01", toDate = "2026-11-30", currency = "EGP", invoiceType = "Sales",
        expectedInvoiceCount = expected, includePosted, confirmIncludePosted = includePosted, partnerId = 39,
    };

    [Fact]
    public async Task PriceChange_MovesTheCustomerStatement_ForUnpaidInvoices()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("PC-P-1", "Purchase", 10, 10, 5))).StatusCode);
        var sale = await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("PC-S-1", "Sales", 10, 4, 20));
        Assert.Equal(HttpStatusCode.Created, sale.StatusCode);
        var before = await Balance(admin, 39);

        var preview = await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/preview", new { items = new[] { new { itemId = 10, newPrice = 30m } }, fromDate = "2026-11-01", toDate = "2026-11-30", currency = "EGP", invoiceType = "Sales", partnerId = 39 });
        output.WriteLine("preview " + (int)preview.StatusCode + " " + await preview.Content.ReadAsStringAsync());
        var apply = await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Change(30m, 1));
        output.WriteLine("apply " + (int)apply.StatusCode + " " + await apply.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, apply.StatusCode);

        var after = await Balance(admin, 39);
        output.WriteLine($"balance before={before} after={after}");
        Assert.Equal(40m, before - after == 0 ? 0m : Math.Abs(after - before)); // 4 x (30 - 20)
    }

    private static object TwoLineSale(string number, int a, int b, string type = "Sales") => new
    {
        invoiceNumber = number, invoiceType = type, itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = 39, partnerInvoiceNo = (string?)null,
        cashboxId = (int?)null, exchangeRate = (decimal?)null, cashboxExchangeRate = (decimal?)null,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, containerStoreId = (int?)null, countryId = (int?)null, driverId = (int?)null,
        actualDriverName = (string?)null, usesExternalDriver = false, externalDriverName = (string?)null, vehicleNumber = (string?)null,
        exportInvoiceCode = (string?)null, discountAmount = 0m, paidAmount = 0m, notes = "QA",
        lines = new[]
        {
            new { itemId = (int?)a, count = (int?)null, weight = (decimal?)null, price = 0m, notes = (string?)null, quantity = (decimal?)2m },
            new { itemId = (int?)b, count = (int?)null, weight = (decimal?)null, price = 0m, notes = (string?)null, quantity = (decimal?)3m },
        },
        containerLines = Array.Empty<object>(),
    };

    private static async Task<string?> Status(HttpClient c, string number)
    {
        var list = await c.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices?pageSize=100&search={number}");
        var s = list.GetProperty("items")[0].GetProperty("priceStatus");
        return s.ValueKind == JsonValueKind.Null ? null : s.GetString();
    }

    [Fact]
    public async Task UnpricedInvoice_BecomesPartiallyPriced_ThenPriced_AndTheCustomerAccountFollowsPricedLinesOnly()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var itemsJson = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Items?pageSize=50");
        output.WriteLine(itemsJson.ToString()[..Math.Min(600, itemsJson.ToString().Length)]);
        var ids = itemsJson.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetInt32()).ToArray();
        int itemA = ids[0], itemB = ids[1];
        foreach (var (n, id) in new[] { ("PC-P-3", itemA), ("PC-P-4", itemB) })
            Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Inv(n, "Purchase", id, 10, 5))).StatusCode);
        var create = await admin.PostAsJsonAsync("/api/v1/Invoices", TwoLineSale("PC-S-3", itemA, itemB));
        output.WriteLine(await create.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var start = await Balance(admin, 39);
        Assert.Equal("Unpriced", await Status(admin, "PC-S-3"));

        object Req(int item, decimal price, int expected) => new
        {
            items = new[] { new { itemId = item, newPrice = price } }, fromDate = "2026-11-01", toDate = "2026-11-30",
            currency = "EGP", invoiceType = "Sales", expectedInvoiceCount = expected, partnerId = 39,
        };

        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Req(itemA, 7m, 1))).StatusCode);
        Assert.Equal("PartiallyPriced", await Status(admin, "PC-S-3"));
        Assert.Equal(start - 14m, await Balance(admin, 39)); // only item 10: 2 x 7

        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Req(itemB, 4m, 1))).StatusCode);
        Assert.Equal("AllItemsPriced", await Status(admin, "PC-S-3"));
        Assert.Equal(start - 14m - 12m, await Balance(admin, 39)); // plus item 11: 3 x 4

        var partial = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Invoices?pageSize=100&PriceStatus=PartiallyPriced&search=PC-S-3");
        Assert.Equal(0, partial.GetProperty("items").GetArrayLength());
    }

    [Fact]
    public async Task SupplierSide_UnpricedPurchase_BecomesPartiallyPriced_ThenPriced_AndTheSupplierAccountFollowsPricedLinesOnly()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var itemsJson = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Items?pageSize=50");
        var ids = itemsJson.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetInt32()).ToArray();
        int itemA = ids[0], itemB = ids[1];
        var start = await Balance(admin, 39);
        var create = await admin.PostAsJsonAsync("/api/v1/Invoices", TwoLineSale("PC-PUR-1", itemA, itemB, "Purchase"));
        output.WriteLine(await create.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        Assert.Equal("Unpriced", await Status(admin, "PC-PUR-1"));
        Assert.Equal(start, await Balance(admin, 39)); // nothing priced, nothing owed

        object Req(int item, decimal price, int expected) => new
        {
            items = new[] { new { itemId = item, newPrice = price } }, fromDate = "2026-11-01", toDate = "2026-11-30",
            currency = "EGP", invoiceType = "Purchase", expectedInvoiceCount = expected, partnerId = 39,
        };

        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Req(itemA, 7m, 1))).StatusCode);
        Assert.Equal("PartiallyPriced", await Status(admin, "PC-PUR-1"));
        Assert.Equal(start + 14m, await Balance(admin, 39)); // we owe the supplier for item A only: 2 x 7

        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Req(itemB, 4m, 1))).StatusCode);
        Assert.Equal("AllItemsPriced", await Status(admin, "PC-PUR-1"));
        Assert.Equal(start + 14m + 12m, await Balance(admin, 39));
    }

    private static async Task<JsonElement> Json(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement.Clone();
}
