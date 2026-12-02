using System.IO.Compression;
using System.Text;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class LogicalRestoreFixtureTests
{
    /// <summary>
    /// Builds a dump in the exact logical format, encrypts it with the real encryptor and, when
    /// LOGICAL_RESTORE_FIXTURE_DIR is set, leaves the files there so tools/logical-restore/restore.py can be run against them.
    /// </summary>
    [Fact]
    public async Task LogicalDump_EncryptsAndDecryptsBackToTheSameRows_AndLeavesAFixtureForTheRestoreTool()
    {
        var dir = Environment.GetEnvironmentVariable("LOGICAL_RESTORE_FIXTURE_DIR") ?? Path.Combine(Path.GetTempPath(), "lrf-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var plain = Path.Combine(dir, "plain.bak");
        var lines = new[]
        {
            """{"kind":"header","format":"minierp-logical-dump","version":1,"database":"fixture","createdUtc":"2026-12-02T20:00:00Z","tableCount":2}""",
            """{"kind":"table","schema":"dbo","name":"Partners","columns":["Id","Name","Active","RowVersion"]}""",
            """{"kind":"row","v":[1,"عميل أ",true,{"bin":"AAECAwQFBgc="}]}""",
            """{"kind":"row","v":[2,"O'Brien Ltd",false,null]}""",
            """{"kind":"table","schema":"dbo","name":"Invoices","columns":["Id","PartnerId","Total"]}""",
            """{"kind":"row","v":[10,1,120.50]}""",
            """{"kind":"row","v":[11,1,30]}""",
            """{"kind":"row","v":[12,2,5.25]}""",
            """{"kind":"end","tables":2,"rows":5}""",
        };
        await using (var f = File.Create(plain))
        await using (var gz = new GZipStream(f, CompressionLevel.Fastest))
            await gz.WriteAsync(Encoding.UTF8.GetBytes(string.Join("\n", lines) + "\n"));

        var key = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        var enc = new AesGcmBackupEncryptor(Options.Create(new BackupOptions { EncryptionKeyBase64 = key }));
        var encPath = Path.Combine(dir, "sample.bak.enc");
        await enc.EncryptAsync(plain, encPath, new BackupEncryptionHeader("fixture", Guid.NewGuid(), Guid.NewGuid(), "2026", DateTime.UtcNow, enc.ActiveKeyId), default);
        await File.WriteAllTextAsync(Path.Combine(dir, "key.txt"), key);

        var back = Path.Combine(dir, "back.bak");
        await enc.DecryptAsync(encPath, back, default);
        Assert.Equal(await File.ReadAllBytesAsync(plain), await File.ReadAllBytesAsync(back));
        var info = await new LogicalVerifyProbe().VerifyAsync(back);
        Assert.True(info);
    }

    private sealed class LogicalVerifyProbe
    {
        public Task<bool> VerifyAsync(string path)
        {
            using var gz = new GZipStream(File.OpenRead(path), CompressionMode.Decompress);
            using var r = new StreamReader(gz);
            var all = r.ReadToEnd();
            return Task.FromResult(all.Contains("\"kind\":\"end\"") && all.Contains("\"tableCount\":2"));
        }
    }
}
