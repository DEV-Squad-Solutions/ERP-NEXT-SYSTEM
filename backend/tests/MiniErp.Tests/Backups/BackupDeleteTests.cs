using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class BackupDeleteTests
{
    private static async Task<BackupHistoryItem> Create(BackupHarness h, string content)
    {
        h.SetContent(content);
        h.Clock.Now = h.Clock.Now.AddHours(1);
        await using var db = h.NewContext();
        var r = await h.NewService(db).CreateManualBackupAsync(new CreateBackupRequest(null, true));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        return r.Value;
    }

    [Fact]
    public async Task Delete_RemovesFileRowAndDriveCopy_AndAudits()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "to-delete");
        var localFile = Directory.EnumerateFiles(h.Options.LocalRoot, "*.bak.enc", SearchOption.AllDirectories).Single();
        var driveId = b.GoogleDriveFileId;
        Assert.NotNull(driveId);

        await using (var db = h.NewContext())
        {
            var r = await h.NewService(db).DeleteBackupAsync(b.Id);
            Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        }

        Assert.False(File.Exists(localFile));
        Assert.DoesNotContain(h.Cloud.Files.Keys, k => k == driveId);
        await using (var db = h.NewContext())
        {
            Assert.False(await db.BackupRecords.AnyAsync(x => x.Id == b.Id));
            var audit = await db.BackupAuditEntries.SingleAsync(x => x.Action == "BackupDeleted" && x.BackupId == b.Id);
            Assert.Contains("local", audit.Details);
            Assert.Contains("drive", audit.Details);
        }
    }

    [Fact]
    public async Task Delete_Missing_ReturnsNotFound()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var r = await h.NewService(db).DeleteBackupAsync(Guid.NewGuid());
        Assert.True(r.IsFailure);
        Assert.Equal("Backups.NotFound", r.Error.Code);
    }

    [Fact]
    public async Task Delete_OtherBackupsAreUntouched()
    {
        using var h = new BackupHarness();
        var keep = await Create(h, "keep-me");
        var drop = await Create(h, "drop-me");
        await using (var db = h.NewContext())
            Assert.True((await h.NewService(db).DeleteBackupAsync(drop.Id)).IsSuccess);
        await using (var db2 = h.NewContext())
        {
            Assert.True(await db2.BackupRecords.AnyAsync(x => x.Id == keep.Id));
            Assert.False(await db2.BackupRecords.AnyAsync(x => x.Id == drop.Id));
        }
        Assert.Single(Directory.EnumerateFiles(h.Options.LocalRoot, "*.bak.enc", SearchOption.AllDirectories));
    }
}
