using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class StorageDestinationTests
{
    private static StorageDestinationService Svc(BackupHarness h, MiniErp.Infrastructure.Persistence.ApplicationDbContext db) =>
        new(db, new TestUser("Admin"), h.Clock);

    private static StorageDestinationRequest Req(string name, string path, StorageProviderType t = StorageProviderType.Local, bool enabled = true) =>
        new(name, t, path, null, enabled);

    [Theory]
    [InlineData(@"D:\PharmacyBackups", true)]
    [InlineData(@"\\192.168.1.100\Backups", true)]
    [InlineData(@"\\NAS-SERVER\SharedBackups", true)]
    [InlineData("/mnt/backups/x", true)]
    [InlineData("relative/path", false)]
    [InlineData("/mnt/../etc", false)]
    [InlineData("", false)]
    public void PathValidation(string p, bool ok) => Assert.Equal(ok, FileStorageChecker.ValidatePath(p) is null);

    [Fact]
    public void Checker_WritableFolder_IsConnected_AndLeavesNoProbe_MissingIsUnavailable()
    {
        var dir = Path.Combine(Path.GetTempPath(), "sd-" + Guid.NewGuid().ToString("N"));
        Assert.Equal(StorageConnectionStatus.Unavailable, FileStorageChecker.Check(dir).Status);
        Directory.CreateDirectory(dir);
        var r = FileStorageChecker.Check(dir);
        Assert.True(r.Status is StorageConnectionStatus.Connected or StorageConnectionStatus.LowSpace);
        Assert.Empty(Directory.GetFileSystemEntries(dir));
        Directory.Delete(dir);
    }

    [Fact]
    public async Task AddListTest_NoSecretsReturned_AndAudited()
    {
        using var h = new BackupHarness();
        var dir = Path.Combine(h.Dir, "nas"); Directory.CreateDirectory(dir);
        await using var db = h.NewContext();
        var s = Svc(h, db);
        var add = await s.AddAsync(new StorageDestinationRequest("NAS", StorageProviderType.Network, dir, "NAS_SECRET_REF", true, true, true, 10, 120, null));
        Assert.True(add.IsSuccess);
        Assert.True(add.Value.HasCredentialRef);
        Assert.DoesNotContain("NAS_SECRET_REF", System.Text.Json.JsonSerializer.Serialize(add.Value));
        var t = await s.TestAsync(add.Value.Id);
        Assert.True(t.Value.ConnectionStatus is StorageConnectionStatus.Connected or StorageConnectionStatus.LowSpace);
        Assert.NotNull(t.Value.LastConnectionCheckUtc);
        Assert.True(await db.BackupAuditEntries.AnyAsync(a => a.Action == "DestinationAdded"));
    }

    [Fact]
    public async Task Test_UnavailablePath_ReportsUnavailable_AndDuplicateNameRejected()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var s = Svc(h, db);
        var a = await s.AddAsync(Req("USB", Path.Combine(h.Dir, "not-mounted")));
        Assert.Equal(StorageConnectionStatus.Unavailable, (await s.TestAsync(a.Value.Id)).Value.ConnectionStatus);
        Assert.True((await s.AddAsync(Req("USB", Path.Combine(h.Dir, "x")))).IsFailure);
        Assert.True((await s.AddAsync(Req("Bad", "relative"))).IsFailure);
    }

    [Fact]
    public async Task LastEnabledDestination_CannotBeDisabledOrRemoved_ButOthersCan_AndRemoveKeepsFiles()
    {
        using var h = new BackupHarness();
        var d1 = Path.Combine(h.Dir, "d1"); var d2 = Path.Combine(h.Dir, "d2"); Directory.CreateDirectory(d1); Directory.CreateDirectory(d2);
        File.WriteAllText(Path.Combine(d2, "keep.bak.enc"), "x");
        await using var db = h.NewContext();
        var s = Svc(h, db);
        var a = (await s.AddAsync(Req("A", d1))).Value;
        var b = (await s.AddAsync(Req("B", d2))).Value;
        Assert.True((await s.SetEnabledAsync(a.Id, false)).IsSuccess);
        Assert.True((await s.SetEnabledAsync(b.Id, false)).IsFailure);
        Assert.True((await s.RemoveAsync(b.Id)).IsFailure);
        Assert.True((await s.SetEnabledAsync(a.Id, true)).IsSuccess);
        Assert.True((await s.RemoveAsync(b.Id)).IsSuccess);
        Assert.True(File.Exists(Path.Combine(d2, "keep.bak.enc")));
    }

    [Fact]
    public async Task OnlyOneDefault()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var s = Svc(h, db);
        var a = (await s.AddAsync(Req("A", Path.Combine(h.Dir, "a")) with { IsDefault = true })).Value;
        var b = (await s.AddAsync(Req("B", Path.Combine(h.Dir, "b")) with { IsDefault = true })).Value;
        var all = (await s.ListAsync()).Value;
        Assert.Single(all, x => x.IsDefault);
        Assert.True(all.Single(x => x.Id == b.Id).IsDefault);
    }
}

public sealed class StorageFanOutTests
{
    [Fact]
    public async Task Backup_IsCopiedToEveryEnabledFolderDestination_AndOneFailureIsPartial()
    {
        using var h = new BackupHarness();
        var good = Path.Combine(h.Dir, "nas");
        var blocker = Path.Combine(h.Dir, "file-not-dir"); File.WriteAllText(blocker, "x");   // a path under a file cannot be created
        await using (var db0 = h.NewContext())
        {
            var s = new StorageDestinationService(db0, new TestUser("Admin"), h.Clock);
            Assert.True((await s.AddAsync(new("NAS", StorageProviderType.Network, good, null))).IsSuccess);
            Assert.True((await s.AddAsync(new("Broken", StorageProviderType.External, Path.Combine(blocker, "sub"), null))).IsSuccess);
        }
        h.SetContent("v1");
        await using var db = h.NewContext();
        var r = await h.NewService(db).CreateManualBackupAsync(new CreateBackupRequest(null, true));
        Assert.True(r.IsSuccess);
        Assert.Equal(BackupOverallStatus.PartiallySucceeded, r.Value.OverallStatus);
        var copies = await db.BackupCopies.AsNoTracking().Where(c => c.BackupId == r.Value.Id).ToListAsync();
        Assert.Equal(2, copies.Count);
        Assert.Single(copies, c => c.UploadStatus == BackupDestinationStatus.Succeeded);
        Assert.Single(copies, c => c.UploadStatus == BackupDestinationStatus.Failed);
        var f = Directory.EnumerateFiles(good, "*.bak.enc", SearchOption.AllDirectories).Single();
        Assert.Empty(Directory.EnumerateFiles(good, "*.part", SearchOption.AllDirectories));
        Assert.StartsWith("MEBK", System.Text.Encoding.ASCII.GetString(File.ReadAllBytes(f), 0, 4));
    }
}

public sealed class RestoreFromCopyTests
{
    [Fact]
    public async Task Restore_FromChosenNasCopy_WorksWhenLocalFileIsGone_AndRefusesAMissingCopy()
    {
        using var h = new BackupHarness();
        var nas = Path.Combine(h.Dir, "nas");
        Guid destId;
        await using (var db0 = h.NewContext())
            destId = (await new StorageDestinationService(db0, new TestUser("Admin"), h.Clock).AddAsync(new("NAS", StorageProviderType.Network, nas, null))).Value.Id;
        h.SetContent("v1");
        Guid id;
        await using (var db = h.NewContext()) id = (await h.NewService(db).CreateManualBackupAsync(new CreateBackupRequest(null, true))).Value.Id;
        h.SetContent("v2-changed");
        foreach (var f in Directory.EnumerateFiles(h.Options.LocalRoot, "*.bak.enc", SearchOption.AllDirectories)) File.Delete(f); // local copy lost
        await using (var db = h.NewContext())
        {
            var copies = (await new StorageDestinationService(db, new TestUser("Admin"), h.Clock).ListCopiesAsync(id)).Value;
            Assert.Single(copies); Assert.DoesNotContain("nas", System.Text.Json.JsonSerializer.Serialize(copies));
            var bad = await h.NewService(db).RestoreAsync(id, new RestoreBackupRequest(BackupRestoreSource.Local, BackupService.PhraseFor("MiniErp_Test", id), Guid.NewGuid()));
            Assert.True(bad.IsFailure);
            Assert.Equal("v2-changed", h.ReadContent());
            var ok = await h.NewService(db).RestoreAsync(id, new RestoreBackupRequest(BackupRestoreSource.Local, BackupService.PhraseFor("MiniErp_Test", id), destId));
            Assert.True(ok.IsSuccess, ok.IsFailure ? ok.Error.Description : "");
        }
        Assert.Equal("v1", h.ReadContent());
    }
}
