using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>The multi-select pricing-state filter: several states at once (OR) on the invoice list and on the bulk price change.</summary>
public sealed class InvoicePriceStatusFilterHttpTests(ITestOutputHelper output)
{
    private static object Sale(string number, params (int itemId, decimal price, decimal qty)[] lines) => new
    {
        invoiceNumber = number, invoiceType = "Sales", itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
        invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = 39, partnerInvoiceNo = (string?)null,
        cashboxId = (int?)null, exchangeRate = (decimal?)null, cashboxExchangeRate = (decimal?)null,
        wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, containerStoreId = (int?)null, countryId = (int?)null, driverId = (int?)null,
        actualDriverName = (string?)null, usesExternalDriver = false, externalDriverName = (string?)null, vehicleNumber = (string?)null,
        exportInvoiceCode = (string?)null, discountAmount = 0m, paidAmount = 0m, notes = "QA",
        lines = lines.Select(l => new { itemId = (int?)l.itemId, count = (int?)null, weight = (decimal?)null, price = l.price, notes = (string?)null, quantity = (decimal?)l.qty }).ToArray(),
        containerLines = Array.Empty<object>(),
    };

    private static async Task<(int a, int b)> SeedAsync(HttpClient admin)
    {
        var itemsJson = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Items?pageSize=50");
        var ids = itemsJson.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetInt32()).ToArray();
        foreach (var (n, id) in new[] { ("MSF-P-A", ids[0]), ("MSF-P-B", ids[1]) })
            Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", new
            {
                invoiceNumber = n, invoiceType = "Purchase", itemsCategoryId = 4, contentType = "Items", paymentTerm = "Credit",
                invoiceDate = "2026-11-10", dueDate = "2026-12-10", storeId = 5, businessPartnerId = 39, partnerInvoiceNo = (string?)null,
                cashboxId = (int?)null, exchangeRate = (decimal?)null, cashboxExchangeRate = (decimal?)null,
                wbWeight = 0m, wbScaleDifference = 0m, wbDiscount = 0m, containerStoreId = (int?)null, countryId = (int?)null, driverId = (int?)null,
                actualDriverName = (string?)null, usesExternalDriver = false, externalDriverName = (string?)null, vehicleNumber = (string?)null,
                exportInvoiceCode = (string?)null, discountAmount = 0m, paidAmount = 0m, notes = "QA",
                lines = new[] { new { itemId = (int?)id, count = (int?)null, weight = (decimal?)null, price = 5m, notes = (string?)null, quantity = (decimal?)10m } },
                containerLines = Array.Empty<object>(),
            })).StatusCode);
        return (ids[0], ids[1]);
    }

    private static async Task<HashSet<string>> Numbers(HttpClient c, string query)
    {
        var list = await c.GetFromJsonAsync<JsonElement>($"/api/v1/Invoices?pageSize=100&{query}");
        return list.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("invoiceNumber").GetString()!).ToHashSet();
    }

    [Fact]
    public async Task List_SeveralStatuses_SelectsTheirUnion_AndRejectsBadValues()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var (a, b) = await SeedAsync(admin);

        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Sale("MSF-U-1", (a, 0m, 2m), (b, 0m, 3m)))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Sale("MSF-P-1", (a, 7m, 2m), (b, 0m, 3m)))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Sale("MSF-F-1", (a, 7m, 2m), (b, 4m, 3m)))).StatusCode);

        var both = await Numbers(admin, "PriceStatuses=Unpriced&PriceStatuses=PartiallyPriced");
        Assert.Contains("MSF-U-1", both);
        Assert.Contains("MSF-P-1", both);
        Assert.DoesNotContain("MSF-F-1", both);

        var pricedOnly = await Numbers(admin, "PriceStatuses=AllItemsPriced");
        Assert.Contains("MSF-F-1", pricedOnly);
        Assert.DoesNotContain("MSF-U-1", pricedOnly);
        Assert.DoesNotContain("MSF-P-1", pricedOnly);

        // The old single parameter unions with the new list.
        var singlePlusMany = await Numbers(admin, "PriceStatus=AllItemsPriced&PriceStatuses=Unpriced");
        Assert.Contains("MSF-U-1", singlePlusMany);
        Assert.Contains("MSF-F-1", singlePlusMany);
        Assert.DoesNotContain("MSF-P-1", singlePlusMany);

        var bad = await admin.GetAsync("/api/v1/Invoices?pageSize=10&PriceStatuses=999");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    public async Task PriceChange_RespectsTheStatusFilter_AndPreviewMatchesApply()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var (a, b) = await SeedAsync(admin);

        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Sale("MSF-U-2", (a, 0m, 2m), (b, 0m, 3m)))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/v1/Invoices", Sale("MSF-P-2", (a, 5m, 2m), (b, 0m, 3m)))).StatusCode);

        object Req(int expected, string statuses) => new
        {
            items = new[] { new { itemId = a, newPrice = 7m } },
            fromDate = "2026-11-01", toDate = "2026-11-30", currency = "EGP", invoiceType = "Sales",
            expectedInvoiceCount = expected, partnerId = 39,
            priceStatuses = statuses.Split(',', StringSplitOptions.RemoveEmptyEntries),
        };

        // Only the fully unpriced invoice matches: the partially priced one is left alone.
        // Apply would reject a wrong expectedInvoiceCount, so a successful apply proves preview and apply agree on the filter.
        // Apply is a dangerous action: confirm with the admin credentials first (step-up), then send the token.
        var stepUp = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "manager1",
            password = ApiHost.Password,
            action = "invoice-price-changes.apply",
            targetId = (string?)null,
        });
        Assert.Equal(HttpStatusCode.OK, stepUp.StatusCode);
        var stepUpToken = (await stepUp.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("confirmationToken").GetString();

        var applyRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/InvoicePriceChanges/apply")
        {
            Content = JsonContent.Create(Req(1, "Unpriced")),
        };
        applyRequest.Headers.Add("X-Step-Up-Confirmation", stepUpToken);
        var apply = await admin.SendAsync(applyRequest);
        output.WriteLine("apply " + (int)apply.StatusCode + " " + await apply.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, apply.StatusCode);

        var after = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Invoices?pageSize=100&search=MSF-P-2");
        Assert.Equal("PartiallyPriced", after.GetProperty("items")[0].GetProperty("priceStatus").GetString());
        var moved = await admin.GetFromJsonAsync<JsonElement>("/api/v1/Invoices?pageSize=100&search=MSF-U-2");
        Assert.Equal("PartiallyPriced", moved.GetProperty("items")[0].GetProperty("priceStatus").GetString());
    }
}
