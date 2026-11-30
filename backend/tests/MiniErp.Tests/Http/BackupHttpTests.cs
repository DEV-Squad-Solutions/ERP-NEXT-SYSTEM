using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>Backup endpoints end to end over the real API and seeded SQLite: roles, defaults, validation and the restore guards.</summary>
public sealed class BackupHttpTests(ITestOutputHelper output)
{
    [Fact]
    public async Task Only_admin_reaches_backup_endpoints()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        foreach (var user in new[] { "accountant1", "sales1", "cashier1" })
        {
            var c = await host.ClientForAsync(user);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/v1/Backups/settings")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/v1/Backups")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsJsonAsync($"/api/v1/Backups/{Guid.NewGuid()}/restore", new { source = 1, confirmationPhrase = "x" })).StatusCode);
        }
    }

    [Fact]
    public async Task Admin_sees_defaults_validates_settings_and_cannot_restore_while_disabled()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 5);
        var admin = await host.ClientForAsync("manager1");

        var s = JsonDocument.Parse(await admin.GetStringAsync("/api/v1/Backups/settings")).RootElement;
        Assert.Equal("01:00", s.GetProperty("timeOfDay").GetString());
        Assert.Equal("Africa/Cairo", s.GetProperty("timeZoneId").GetString());
        Assert.Equal(55, s.GetProperty("retentionCount").GetInt32());

        var bad = await admin.PutAsJsonAsync("/api/v1/Backups/settings", new
        {
            frequency = 2, timeOfDay = "25:99", timeZoneId = "Africa/Cairo", weeklyDay = 5, monthlyDay = 1, localEnabled = true,
            googleDriveEnabled = true, retentionCount = 55, sixHourlyRetentionCount = 120, scheduleEnabled = true,
        });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);

        var ok = await admin.PutAsJsonAsync("/api/v1/Backups/settings", new
        {
            frequency = 1, timeOfDay = "01:00", timeZoneId = "Africa/Cairo", weeklyDay = 5, monthlyDay = 1, localEnabled = true,
            googleDriveEnabled = false, retentionCount = 55, sixHourlyRetentionCount = 120, scheduleEnabled = true,
        });
        Assert.True(ok.StatusCode == HttpStatusCode.OK, await ok.Content.ReadAsStringAsync());

        var history = JsonDocument.Parse(await admin.GetStringAsync("/api/v1/Backups?pageSize=5")).RootElement;
        Assert.Equal(0, history.GetProperty("totalCount").GetInt32());

        var missing = await admin.GetAsync($"/api/v1/Backups/{Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);

        // Restore is off by default on a server: even an Admin with a phrase is refused, and nothing is touched.
        var restore = await admin.PostAsJsonAsync($"/api/v1/Backups/{Guid.NewGuid()}/restore", new { source = 1, confirmationPhrase = "x" });
        Assert.Equal(HttpStatusCode.Forbidden, restore.StatusCode);
    }
}
