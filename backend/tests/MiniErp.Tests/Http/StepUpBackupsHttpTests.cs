using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>Backup restore and delete are dangerous: they require the admin step-up token.</summary>
public sealed class StepUpBackupsHttpTests(ITestOutputHelper output)
{
    private const string StepUpHeader = "X-Step-Up-Confirmation";

    private static async Task<string> StepUpToken(HttpClient admin, string action, string? targetId)
    {
        var confirm = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new
        {
            userName = "manager1",
            password = ApiHost.Password,
            action,
            targetId,
        });
        Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
        var body = await confirm.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("confirmationToken").GetString()!;
    }

    [Fact]
    public async Task BackupRestoreAndDelete_RequireStepUp_BoundToActionAndTarget()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 1);
        var admin = await host.ClientForAsync("manager1");
        var backupId = Guid.NewGuid();

        // No token: refused with the step-up code.
        var bareRestore = await admin.PostAsJsonAsync($"/api/v1/Backups/{backupId}/restore", new
        {
            source = 1,
            confirmationPhrase = "RESTORE anything",
        });
        Assert.Equal(HttpStatusCode.Forbidden, bareRestore.StatusCode);
        Assert.Contains("StepUpRequired", await bareRestore.Content.ReadAsStringAsync());

        var bareDelete = await admin.DeleteAsync($"/api/v1/Backups/{backupId}");
        Assert.Equal(HttpStatusCode.Forbidden, bareDelete.StatusCode);

        // A delete token does not unlock restore.
        var deleteToken = await StepUpToken(admin, "backups.delete", backupId.ToString());
        var wrongAction = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/Backups/{backupId}/restore")
        {
            Content = JsonContent.Create(new { source = 1, confirmationPhrase = "RESTORE anything" }),
        };
        wrongAction.Headers.Add(StepUpHeader, deleteToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.SendAsync(wrongAction)).StatusCode);

        // The restore token passes the guard; the server's disabled-restore gate answers instead (no StepUpRequired).
        var restoreToken = await StepUpToken(admin, "backups.restore", backupId.ToString());
        var restore = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/Backups/{backupId}/restore")
        {
            Content = JsonContent.Create(new { source = 1, confirmationPhrase = "RESTORE anything" }),
        };
        restore.Headers.Add(StepUpHeader, restoreToken);
        var restoreResponse = await admin.SendAsync(restore);
        var restoreText = await restoreResponse.Content.ReadAsStringAsync();
        output.WriteLine("restore with token -> " + (int)restoreResponse.StatusCode + " " + restoreText[..Math.Min(120, restoreText.Length)]);
        Assert.DoesNotContain("StepUpRequired", restoreText);
        Assert.Contains("RestoreDisabled", restoreText);

        // And the delete token passes the delete guard.
        var delete = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/Backups/{backupId}");
        delete.Headers.Add(StepUpHeader, deleteToken);
        var deleteResponse = await admin.SendAsync(delete);
        output.WriteLine("delete with token -> " + (int)deleteResponse.StatusCode);
        Assert.NotEqual(HttpStatusCode.Forbidden, deleteResponse.StatusCode);
    }
}
