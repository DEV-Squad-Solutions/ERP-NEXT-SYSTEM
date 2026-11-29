using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

public sealed class InvoiceHttpTests(ITestOutputHelper output)
{
    private static object Inv(string number, string type, int itemId, decimal qty, decimal price, int storeId = 5, int partnerId = 39, decimal discount = 0, decimal paid = 0) => new
    {
        invoiceNumber = number, invoiceType = type, itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId, businessPartnerId = partnerId, partnerInvoiceNo = (string?)null,
        cashboxId = (int?)null, exchangeRate = (decimal?)null, cashboxExchangeRate = (decimal?)null,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, containerStoreId = (int?)null, countryId = (int?)null, driverId = (int?)null,
        actualDriverName = (string?)null, usesExternalDriver = false, externalDriverName = (string?)null, vehicleNumber = (string?)null,
        exportInvoiceCode = (string?)null, discountAmount = discount, paidAmount = paid, notes = "QA",
        lines = new[] { new { itemId = (int?)itemId, count = (int?)null, weight = (decimal?)null, price, notes = (string?)null, quantity = (decimal?)qty } },
        containerLines = Array.Empty<object>(),
    };

    private static async Task<JsonElement> Json(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement.Clone();

    /// <summary>Signed partner balance from the statement summary: positive = we owe the partner, negative = the partner owes us.</summary>
    private static async Task<decimal> Balance(HttpClient c, int partner)
    {
        var sum = (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Statements/partner?businessPartnerId={partner}")).GetProperty("summary");
        var amount = sum.GetProperty("closingBalanceAmount").GetDecimal();
        var text = sum.GetProperty("closingBalanceDescription").GetString() ?? "";
        return text.Contains("له") ? amount : text.Contains("عليه") ? -amount : 0m;
    }

    private static async Task<int> Count(HttpClient c, string search) =>
        (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices?pageSize=100&search={Uri.EscapeDataString(search)}")).GetProperty("items").GetArrayLength();

    [Fact]
    public async Task Purchase_and_sale_over_http_store_correct_totals_cost_and_balances_and_bad_requests_change_nothing()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var start = await Balance(admin, 39);

        // Purchase 10 @ 5 = 50.
        var p1 = await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("QA-P-1", "Purchase", 10, 10, 5));
        Assert.Equal(HttpStatusCode.Created, p1.StatusCode);
        var j1 = await Json(p1);
        Assert.Equal(50m, j1.GetProperty("total").GetDecimal());
        Assert.Equal(50m, j1.GetProperty("remainingAmount").GetDecimal());
        var l1 = j1.GetProperty("lines")[0];
        Assert.Equal(50m, l1.GetProperty("total").GetDecimal());
        Assert.Equal(10m, l1.GetProperty("quantityAfter").GetDecimal());
        Assert.Equal(50m, await Balance(admin, 39) - start);

        // Purchase 10 @ 7 = 70: moving average cost becomes (50 + 70) / 20 = 6 and stock 20.
        var j2 = await Json(await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("QA-P-2", "Purchase", 10, 10, 7)));
        var l2 = j2.GetProperty("lines")[0];
        Assert.Equal(20m, l2.GetProperty("quantityAfter").GetDecimal());
        Assert.Equal(6m, l2.GetProperty("averageCostAfter").GetDecimal());
        Assert.Equal(120m, await Balance(admin, 39) - start);

        // Sale 4 @ 10 with a 5 discount from partner 21: subtotal 40, total 35, cost 4 x 6 = 24, stock 16.
        var salesStart = await Balance(admin, 21);
        var sale = await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("QA-S-1", "Sales", 10, 4, 10, partnerId: 21, discount: 5));
        Assert.Equal(HttpStatusCode.Created, sale.StatusCode);
        var js = await Json(sale);
        Assert.Equal(40m, js.GetProperty("subtotal").GetDecimal());
        Assert.Equal(5m, js.GetProperty("discountAmount").GetDecimal());
        Assert.Equal(35m, js.GetProperty("total").GetDecimal());
        var ls = js.GetProperty("lines")[0];
        Assert.Equal(6m, ls.GetProperty("unitCost").GetDecimal());
        Assert.Equal(24m, ls.GetProperty("inventoryTotalCost").GetDecimal());
        Assert.Equal(16m, ls.GetProperty("quantityAfter").GetDecimal());
        Assert.Equal(-35m, await Balance(admin, 21) - salesStart);
        var saleId = js.GetProperty("id").GetInt32();

        // Bad requests are rejected and change nothing (invoice count and partner balance stay the same).
        var invoicesBefore = await Count(admin, "QA-");
        var balBefore = await Balance(admin, 21);
        var bad = new (string Name, object Body)[]
        {
            ("zero quantity", Inv("QA-S-3", "Sales", 10, 0, 10, partnerId: 21)),
            ("negative price", Inv("QA-S-4", "Sales", 10, 1, -3, partnerId: 21)),
            ("unknown item", Inv("QA-S-5", "Sales", 999999, 1, 10, partnerId: 21)),
            ("unknown store", Inv("QA-S-6", "Sales", 10, 1, 10, storeId: 999999, partnerId: 21)),
            ("unknown partner", Inv("QA-S-7", "Sales", 10, 1, 10, partnerId: 999999)),
            ("discount above subtotal", Inv("QA-S-8", "Sales", 10, 1, 10, partnerId: 21, discount: 500)),
        };
        foreach (var (name, body) in bad)
        {
            var r = await admin.PostAsJsonAsync("/api/v1/Invoices", body);
            output.WriteLine($"## {name} -> {(int)r.StatusCode}");
            Assert.True(r.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.Conflict or HttpStatusCode.UnprocessableEntity, $"{name} -> {(int)r.StatusCode}");
        }
        Assert.Equal(invoicesBefore, await Count(admin, "QA-"));
        Assert.Equal(balBefore, await Balance(admin, 21));

        // An empty number is accepted and a number is generated (numbering settings), it is not stored empty.
        var auto = await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("", "Purchase", 10, 1, 5));
        Assert.Equal(HttpStatusCode.Created, auto.StatusCode);
        var autoNo = (await Json(auto)).GetProperty("invoiceNumber").GetString();
        output.WriteLine($"## generated invoice number: '{autoNo}'");
        Assert.False(string.IsNullOrWhiteSpace(autoNo));
        invoicesBefore = await Count(admin, "QA-");

        // Same invoice number again: recorded, never a 5xx.
        var dup = await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("QA-S-1", "Sales", 10, 1, 10, partnerId: 21));
        output.WriteLine($"## duplicate invoice number -> {(int)dup.StatusCode}");
        Assert.True((int)dup.StatusCode < 500);

        // Roles: cashier cannot delete. Admin deletes the sale; it disappears and the partner balance returns.
        var cashier = await host.ClientForAsync("cashier1");
        Assert.Equal(HttpStatusCode.Forbidden, (await cashier.DeleteAsync($"/api/v1/Invoices/{saleId}")).StatusCode);
        // Delete needs the row version read from the server; without it the request is rejected and the invoice stays.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.DeleteAsync($"/api/v1/Invoices/{saleId}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/v1/Invoices/{saleId}")).StatusCode);
        var rv = Uri.EscapeDataString(js.GetProperty("rowVersion").GetString()!);
        var del = await admin.DeleteAsync($"/api/v1/Invoices/{saleId}?rowVersion={rv}");
        Assert.True(del.StatusCode is HttpStatusCode.NoContent or HttpStatusCode.OK, $"delete -> {(int)del.StatusCode}");
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/v1/Invoices/{saleId}")).StatusCode);
        // Back to the start except the 10 of the duplicate-number sale created above (it was accepted, see the note there).
        Assert.Equal(salesStart - 10m, await Balance(admin, 21));

        // Selling more than the stock is accepted by design: the extra quantity is saved as pending cost, not rejected.
        var over = await admin.PostAsJsonAsync("/api/v1/Invoices", Inv("QA-S-9", "Sales", 10, 1000, 10, partnerId: 21));
        Assert.Equal(HttpStatusCode.Created, over.StatusCode);
        var ol = (await Json(over)).GetProperty("lines")[0];
        output.WriteLine($"## oversell 1000 of 20: costStatus {ol.GetProperty("costStatus")} pending {ol.GetProperty("pendingCostQuantity")}");
        Assert.True(ol.GetProperty("pendingCostQuantity").GetDecimal() > 0m);
        Assert.NotEqual("Final", ol.GetProperty("costStatus").GetString());
    }
}
