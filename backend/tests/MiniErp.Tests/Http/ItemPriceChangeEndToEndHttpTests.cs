using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>End to end over HTTP: change the price of ONE item among several lines, check invoice total, journal entry and partner account.</summary>
public sealed class ItemPriceChangeEndToEndHttpTests(ITestOutputHelper output)
{
    private const int Partner = 39;

    private static object Body(string number, string type, int[] items, decimal[] qty, decimal[] price, decimal paid = 0, int? cashbox = null) => new
    {
        invoiceNumber = number, invoiceType = type, itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = Partner, partnerInvoiceNo = (string?)null,
        cashboxId = cashbox, exchangeRate = (decimal?)null, cashboxExchangeRate = (decimal?)null,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, containerStoreId = (int?)null, countryId = (int?)null, driverId = (int?)null,
        actualDriverName = (string?)null, usesExternalDriver = false, externalDriverName = (string?)null, vehicleNumber = (string?)null,
        exportInvoiceCode = (string?)null, discountAmount = 0m, paidAmount = paid, notes = "E2E",
        lines = items.Select((id, i) => new { itemId = (int?)id, count = (int?)null, weight = (decimal?)null, price = price[i], notes = (string?)null, quantity = (decimal?)qty[i] }).ToArray(),
        containerLines = Array.Empty<object>(),
    };

    /// <summary>Signed: positive = we owe the partner, negative = the partner owes us.</summary>
    private static async Task<decimal> Balance(HttpClient c)
    {
        var sum = (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Statements/partner?businessPartnerId={Partner}")).GetProperty("summary");
        var amount = sum.GetProperty("closingBalanceAmount").GetDecimal();
        var text = sum.GetProperty("closingBalanceDescription").GetString() ?? "";
        return text.Contains("له") ? amount : text.Contains("عليه") ? -amount : 0m;
    }

    private static async Task<JsonElement> Find(HttpClient c, string number) =>
        (await c.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices?pageSize=100&search={number}")).GetProperty("items")[0];

    private static async Task<(int Entries, decimal Debit, decimal Credit)> Journal(HttpClient c, int invoiceId, string number)
    {
        var list = await c.GetFromJsonAsync<JsonElement>($"/api/v1/JournalEntries?pageSize=100&SourceType=Invoice&SourceId={invoiceId}");
        var mine = list.GetProperty("items").EnumerateArray()
            .Where(e => e.GetProperty("sourceNumber").ValueKind == JsonValueKind.String && e.GetProperty("sourceNumber").GetString() == number).ToArray();
        return (mine.Length, mine.Sum(e => e.GetProperty("totalDebit").GetDecimal()), mine.Sum(e => e.GetProperty("totalCredit").GetDecimal()));
    }

    private static object Change(string type, int item, decimal price, int expected, bool includePosted = false) => new
    {
        items = new[] { new { itemId = item, newPrice = price } }, fromDate = "2026-11-01", toDate = "2026-11-30", currency = "EGP",
        invoiceType = type, expectedInvoiceCount = expected, includePosted, confirmIncludePosted = includePosted, partnerId = Partner,
    };

    [Theory]
    [InlineData("Sales", -1)]
    [InlineData("Purchase", 1)]
    public async Task ChangingOneItemsPrice_UpdatesInvoiceTotal_JournalEntry_AndPartnerAccount_ForUnpaidThenPaidInvoices(string type, int sign)
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var itemsJson = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Items?pageSize=50");
        var ids = itemsJson.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetInt32()).Take(3).ToArray();
        var cashbox = (await admin.GetFromJsonAsync<JsonElement>("/api/v1/Cashboxes?pageSize=10")).GetProperty("items")[0].GetProperty("id").GetInt32();
        if (type == "Sales") // stock to sell
            Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Body("E2E-STOCK", "Purchase", ids, [100, 100, 100], [1, 1, 1]))).StatusCode);

        int[] lines = ids; decimal[] qty = [2, 3, 1]; decimal[] price = [10, 20, 50]; // 20 + 60 + 50 = 130
        var target = ids[1];                                                         // change only the middle item: 20 -> 25, 3 x 5 = +15

        // ---- 1) unpaid invoice
        var create = await admin.PostAsJsonAsync("/api/v1/Invoices", Body("E2E-1", type, lines, qty, price));
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var inv1 = await Find(admin, "E2E-1"); var id1 = inv1.GetProperty("id").GetInt32();
        var balBefore = await Balance(admin); var jBefore = await Journal(admin, id1, "E2E-1");
        output.WriteLine($"[{type}] unpaid BEFORE: total={inv1.GetProperty("total").GetDecimal()} balance={balBefore} journal(entries={jBefore.Entries},debit={jBefore.Debit},credit={jBefore.Credit})");
        Assert.Equal(130m, inv1.GetProperty("total").GetDecimal());

        var apply = await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Change(type, target, 25m, 1));
        Assert.Equal(HttpStatusCode.OK, apply.StatusCode);
        var inv1b = await Find(admin, "E2E-1"); var jAfter = await Journal(admin, id1, "E2E-1"); var balAfter = await Balance(admin);
        output.WriteLine($"[{type}] unpaid AFTER : total={inv1b.GetProperty("total").GetDecimal()} balance={balAfter} journal(entries={jAfter.Entries},debit={jAfter.Debit},credit={jAfter.Credit})");
        Assert.Equal(145m, inv1b.GetProperty("total").GetDecimal());
        Assert.True(jAfter.Entries >= 1);
        Assert.Equal(jBefore.Debit + 15m, jAfter.Debit);
        Assert.Equal(jBefore.Credit + 15m, jAfter.Credit);
        Assert.Equal(balBefore + sign * 15m, balAfter);
        var lineOfTarget = (await admin.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices/{id1}")).GetProperty("lines").EnumerateArray().Single(l => l.GetProperty("itemId").GetInt32() == target);
        Assert.Equal(25m, lineOfTarget.GetProperty("price").GetDecimal());
        Assert.Equal(75m, lineOfTarget.GetProperty("total").GetDecimal());

        // ---- 2) paid invoice (10 paid on credit): skipped by default, changed with include-paid
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Body("E2E-2", type, lines, qty, price, paid: 10, cashbox: cashbox))).StatusCode);
        var inv2 = await Find(admin, "E2E-2"); var id2 = inv2.GetProperty("id").GetInt32();
        var bal2 = await Balance(admin); var j2 = await Journal(admin, id2, "E2E-2");
        var preview = await (await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/preview", new
        {
            items = new[] { new { itemId = target, newPrice = 25m } }, fromDate = "2026-11-01", toDate = "2026-11-30", currency = "EGP", invoiceType = type, partnerId = Partner,
        })).Content.ReadFromJsonAsync<JsonElement>();
        output.WriteLine($"[{type}] paid default preview: eligible={preview.GetProperty("invoicesEligible").GetInt32()} paidNotIncluded={preview.GetProperty("paidInvoicesNotIncluded").GetInt32()}");
        Assert.Equal(0, preview.GetProperty("invoicesEligible").GetInt32());
        Assert.Equal(1, preview.GetProperty("paidInvoicesNotIncluded").GetInt32());
        Assert.Equal(bal2, await Balance(admin)); // nothing moved

        var withPaid = await admin.PostAsJsonAsync("/api/v1/InvoicePriceChanges/apply", Change(type, target, 25m, 1, includePosted: true));
        output.WriteLine($"[{type}] paid include-paid apply: {(int)withPaid.StatusCode}");
        Assert.Equal(HttpStatusCode.OK, withPaid.StatusCode);
        var inv2b = await Find(admin, "E2E-2"); var j2b = await Journal(admin, id2, "E2E-2"); var bal2b = await Balance(admin);
        output.WriteLine($"[{type}] paid BEFORE: total={inv2.GetProperty("total").GetDecimal()} remaining={inv2.GetProperty("remainingAmount").GetDecimal()} balance={bal2} journal(debit={j2.Debit},credit={j2.Credit})");
        output.WriteLine($"[{type}] paid AFTER : total={inv2b.GetProperty("total").GetDecimal()} remaining={inv2b.GetProperty("remainingAmount").GetDecimal()} balance={bal2b} journal(debit={j2b.Debit},credit={j2b.Credit})");
        Assert.Equal(145m, inv2b.GetProperty("total").GetDecimal());
        Assert.Equal(inv2.GetProperty("remainingAmount").GetDecimal() + 15m, inv2b.GetProperty("remainingAmount").GetDecimal());
        Assert.Equal(bal2 + sign * 15m, bal2b);
        Assert.Equal(j2.Debit + 15m, j2b.Debit);
        Assert.Equal(j2.Credit + 15m, j2b.Credit);
    }
}
