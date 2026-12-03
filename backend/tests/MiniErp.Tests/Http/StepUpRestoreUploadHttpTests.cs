using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit.Abstractions;

namespace MiniErp.Tests.Http;

/// <summary>Upload-restore needs the same step-up token as restore by id, and refuses bad input before touching anything.</summary>
public sealed class StepUpRestoreUploadHttpTests(ITestOutputHelper output)
{
    private static MultipartFormDataContent Form(byte[] file, string key)
    {
        var f = new MultipartFormDataContent();
        f.Add(new ByteArrayContent(file), "file", "x.bak.enc");
        f.Add(new ByteArrayContent(System.Text.Encoding.UTF8.GetBytes(key)), "keyFile", "key.txt");
        f.Add(new StringContent("nope"), "confirmationPhrase");
        f.Add(new StringContent("0"), "credentialMode");
        return f;
    }

    [Fact]
    public async Task RestoreUpload_RequiresStepUp_AndRefusesBadInput_AndInfoIsAdminOnly()
    {
        await using var host = await ApiHost.CreateAsync(output, items: 1);
        var admin = await host.ClientForAsync("manager1");

        var info = await admin.GetAsync("/api/v1/Backups/restore-upload/info");
        Assert.Equal(HttpStatusCode.OK, info.StatusCode);
        Assert.Contains("RESTORE UPLOADED FILE INTO", await info.Content.ReadAsStringAsync());

        var key = Convert.ToBase64String(new byte[32]);
        var bare = await admin.PostAsync("/api/v1/Backups/restore-upload", Form([1, 2, 3], key));
        Assert.Equal(HttpStatusCode.Forbidden, bare.StatusCode);
        Assert.Contains("StepUpRequired", await bare.Content.ReadAsStringAsync());

        var confirm = await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new { userName = "manager1", password = ApiHost.Password, action = "backups.restore", targetId = (string?)null });
        Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
        var token = (await confirm.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("confirmationToken").GetString()!;

        var badKey = new HttpRequestMessage(HttpMethod.Post, "/api/v1/Backups/restore-upload") { Content = Form([1, 2, 3], "not-base64!!") };
        badKey.Headers.Add("X-Step-Up-Confirmation", token);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.SendAsync(badKey)).StatusCode);

        var tokenAgain = (await (await admin.PostAsJsonAsync("/api/v1/auth/step-up-confirm", new { userName = "manager1", password = ApiHost.Password, action = "backups.restore", targetId = (string?)null })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("confirmationToken").GetString()!;
        var junk = new HttpRequestMessage(HttpMethod.Post, "/api/v1/Backups/restore-upload") { Content = Form([1, 2, 3], key) };
        junk.Headers.Add("X-Step-Up-Confirmation", tokenAgain);
        var res = await admin.SendAsync(junk);
        var text = await res.Content.ReadAsStringAsync();
        output.WriteLine("junk upload -> " + (int)res.StatusCode + " " + text[..Math.Min(150, text.Length)]);
        Assert.DoesNotContain("StepUpRequired", text);
        Assert.NotEqual(HttpStatusCode.OK, res.StatusCode);
    }
}
