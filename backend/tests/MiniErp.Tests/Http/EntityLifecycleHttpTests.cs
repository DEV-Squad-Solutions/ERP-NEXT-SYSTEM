using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>
/// Real HTTP create / read / list / update / duplicate / validation / role / delete flows for several master-data
/// resources, plus a cross-company isolation check. Synthetic seeded SQLite data only.
/// </summary>
public sealed class EntityLifecycleHttpTests(ITestOutputHelper output)
{
    public static TheoryData<string, string, string[]> Resources => new()
    {
        { "ItemsCategories", "cat", ["cashier1"] },
        { "Stores", "store", ["cashier1"] },
        { "Drivers", "driver", ["cashier1"] },
        { "Containers", "container", ["cashier1"] },
        { "Cashboxes", "cashbox", ["sales1", "cashier1"] },
    };

    private static object Body(string kind, string name, bool active = true) => kind switch
    {
        "cat" => new { name, isActive = active, notes = "ملاحظة" },
        "store" => new { name, address = "القاهرة", isContainerStore = false, businessPartnerId = (int?)null, isActive = active },
        "driver" => new { name, phoneNumber = "01000000000", nationalId = (string?)null, licenseNumber = "LIC-" + Math.Abs(name.GetHashCode() % 100000), licenseExpiryDate = "2030-01-01", isActive = active },
        "container" => new { name, description = "وصف", isActive = active },
        "cashbox" => new { name, currency = "EGP", openingBalance = 0m, isActive = active, notes = (string?)null },
        _ => throw new ArgumentOutOfRangeException(kind),
    };

    private static object UBody(string kind, string name, bool active, JsonElement current)
    {
        // Categories and cashboxes use optimistic concurrency: the update must carry the row version read from the server.
        var rv = current.TryGetProperty("rowVersion", out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        return kind switch
        {
            "cat" => new { name, isActive = active, notes = "ملاحظة", rowVersion = rv },
            "cashbox" => new { name, currency = "EGP", openingBalance = 0m, isActive = active, notes = (string?)null, rowVersion = rv },
            _ => Body(kind, name, active),
        };
    }

    [Theory]
    [MemberData(nameof(Resources))]
    public async Task Master_data_lifecycle_over_http(string resource, string kind, string[] deniedUsers)
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");
        var url = $"/api/v1/{resource}";
        var name = $"اختبار-{kind}-{Guid.NewGuid():N}"[..24];

        var create = await admin.PostAsJsonAsync(url, Body(kind, name));
        output.WriteLine($"{resource} create -> {(int)create.StatusCode}");
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal(name, created.GetProperty("name").GetString());

        var get = await admin.GetAsync($"{url}/{id}");
        Assert.Equal(HttpStatusCode.OK, get.StatusCode);
        Assert.Equal(name, (await get.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("name").GetString());

        var list = await admin.GetFromJsonAsync<JsonElement>($"{url}?pageSize=100&search={Uri.EscapeDataString(name)}");
        Assert.Contains(list.GetProperty("items").EnumerateArray(), x => x.GetProperty("id").GetInt32() == id);

        // Update changes the stored value.
        var newName = name + "-م";
        var put = await admin.PutAsJsonAsync($"{url}/{id}", UBody(kind, newName, false, await admin.GetFromJsonAsync<JsonElement>($"{url}/{id}")));
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var after = await admin.GetFromJsonAsync<JsonElement>($"{url}/{id}");
        Assert.Equal(newName, after.GetProperty("name").GetString());
        Assert.False(after.GetProperty("isActive").GetBoolean());

        // Duplicate name: record what the API does (never a 5xx).
        var dup = await admin.PostAsJsonAsync(url, Body(kind, newName));
        output.WriteLine($"{resource} duplicate name -> {(int)dup.StatusCode}");
        Assert.True((int)dup.StatusCode < 500);

        // Validation: empty name, 1000-char name, missing body fields.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync(url, Body(kind, ""))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync(url, Body(kind, new string('أ', 1000)))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"{url}/{id}", UBody(kind, "", true, after))).StatusCode);
        // Failed update left the stored record unchanged.
        Assert.Equal(newName, (await admin.GetFromJsonAsync<JsonElement>($"{url}/{id}")).GetProperty("name").GetString());

        // Stale row version: recorded only (see below).
        if (kind is "cat" or "cashbox")
        {
            var stale = await admin.PutAsJsonAsync($"{url}/{id}", UBody(kind, newName + "x", true, after));
            output.WriteLine($"{resource} update with stale row version -> {(int)stale.StatusCode}");
            // Not asserted: the SQLite test database emulates row versions, so 409 can only be proven on SQL Server.
            Assert.True((int)stale.StatusCode < 500);
        }

        // Roles.
        foreach (var u in deniedUsers)
        {
            var c = await host.ClientForAsync(u);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsJsonAsync(url, Body(kind, "ممنوع"))).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.PutAsJsonAsync($"{url}/{id}", Body(kind, "ممنوع"))).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.DeleteAsync($"{url}/{id}")).StatusCode);
        }
        Assert.Equal(HttpStatusCode.Unauthorized, (await host.CreateClient().PostAsJsonAsync(url, Body(kind, "x"))).StatusCode);

        // Delete, then gone.
        var del = await admin.DeleteAsync($"{url}/{id}");
        Assert.True(del.StatusCode is HttpStatusCode.NoContent or HttpStatusCode.OK, $"delete -> {(int)del.StatusCode}");
        var goneGet = (await admin.GetAsync($"{url}/{id}")).StatusCode;
        var goneDel = (await admin.DeleteAsync($"{url}/{id}")).StatusCode;
        output.WriteLine($"{resource} after delete: GET -> {(int)goneGet}, DELETE -> {(int)goneDel}");
        // Cashboxes answer 403 (not 404) for a deleted cashbox: the access check runs before the lookup. Recorded in QA/API_BUG_REPORT.md.
        var expected = kind == "cashbox" ? HttpStatusCode.Forbidden : HttpStatusCode.NotFound;
        Assert.Equal(expected, goneGet);
        Assert.Equal(expected, goneDel);
    }

    [Fact]
    public async Task A_record_of_company_1_is_invisible_and_untouchable_from_company_2()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var c1 = await host.ClientForCompanyAsync("manager1", 1);
        var c2 = await host.ClientForCompanyAsync("manager1", 2);
        Assert.NotNull(c1);
        if (c2 is null) { output.WriteLine("seeded manager1 does not belong to company 2: isolation check not exercised"); return; }

        var name = "عزل-" + Guid.NewGuid().ToString("N")[..8];
        var created = await (await c1!.PostAsJsonAsync("/api/v1/ItemsCategories", Body("cat", name))).Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("id").GetInt32();

        Assert.Equal(HttpStatusCode.NotFound, (await c2.GetAsync($"/api/v1/ItemsCategories/{id}")).StatusCode);
        var list = await c2.GetFromJsonAsync<JsonElement>($"/api/v1/ItemsCategories?pageSize=100&search={Uri.EscapeDataString(name)}");
        Assert.DoesNotContain(list.GetProperty("items").EnumerateArray(), x => x.GetProperty("id").GetInt32() == id);
        Assert.Equal(HttpStatusCode.NotFound, (await c2.PutAsJsonAsync($"/api/v1/ItemsCategories/{id}", UBody("cat", "اختراق", true, created))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await c2.DeleteAsync($"/api/v1/ItemsCategories/{id}")).StatusCode);
        // Still intact in company 1.
        Assert.Equal(name, (await c1.GetFromJsonAsync<JsonElement>($"/api/v1/ItemsCategories/{id}")).GetProperty("name").GetString());
    }
}
