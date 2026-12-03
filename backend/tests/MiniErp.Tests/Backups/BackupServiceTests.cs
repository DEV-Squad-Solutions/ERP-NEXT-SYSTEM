using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Identity;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class BackupServiceTests
{
    private static async Task<BackupHistoryItem> Create(BackupHarness h, string content, string? note = null)
    {
        h.SetContent(content);
        h.Clock.Now = h.Clock.Now.AddHours(1);
        await using var db = h.NewContext();
        var r = await h.NewService(db).CreateManualBackupAsync(new CreateBackupRequest(note, true));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        return r.Value;
    }

    private static RestoreBackupRequest Confirm(Guid id, BackupRestoreSource src = BackupRestoreSource.Local) =>
        new(src, BackupService.PhraseFor("MiniErp_Test", id));

    [Fact]
    public async Task Download_ReturnsTheEncryptedFile_ForLocalBackups_AndRefusesUnknownOrMissingCopies()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "v1");
        await using var db = h.NewContext();
        var svc = h.NewService(db);

        var ok = await svc.GetDownloadAsync(b.Id);
        Assert.True(ok.IsSuccess, ok.IsFailure ? ok.Error.Description : "");
        Assert.Equal(b.FileName, ok.Value.FileName);
        Assert.True(File.Exists(ok.Value.AbsolutePath));
        Assert.Equal(new FileInfo(ok.Value.AbsolutePath).Length, ok.Value.SizeBytes);
        Assert.StartsWith("MEBK", System.Text.Encoding.ASCII.GetString(await File.ReadAllBytesAsync(ok.Value.AbsolutePath), 0, 4));

        var missing = await svc.GetDownloadAsync(Guid.NewGuid());
        Assert.True(missing.IsFailure);

        // Drive-only copy (local file gone): refused with the local-source message.
        File.Delete(ok.Value.AbsolutePath);
        var gone = await svc.GetDownloadAsync(b.Id);
        Assert.True(gone.IsFailure);
        Assert.Equal("Backups.SourceUnavailable", gone.Error.Code);
    }

    [Fact]
    public async Task ManualBackup_WritesEncryptedLocalAndDrive_WithChecksumAndStatuses()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "v1");
        Assert.Equal(BackupOverallStatus.Succeeded, b.OverallStatus);
        Assert.Equal(BackupDestinationStatus.Succeeded, b.LocalStatus);
        Assert.Equal(BackupDestinationStatus.Succeeded, b.GoogleDriveStatus);
        Assert.Equal(BackupVerificationStatus.Verified, b.VerificationStatus);
        Assert.NotNull(b.GoogleDriveFileId);
        Assert.Equal(64, b.Sha256!.Length);
        Assert.True(b.SizeBytes > 0);
        var file = Directory.EnumerateFiles(h.Options.LocalRoot, "*.bak.enc", SearchOption.AllDirectories).Single();
        Assert.Contains(Path.Combine("MiniErp_Test", "2026"), file);          // organised by database and year
        Assert.StartsWith("MEBK", System.Text.Encoding.ASCII.GetString(File.ReadAllBytes(file), 0, 4)); // encrypted, not a raw .bak
        Assert.Empty(Directory.EnumerateFiles(h.Options.SqlStagingDirectory, "*.bak").Concat(Directory.EnumerateFiles(h.Options.SqlStagingDirectory, "*.enc"))); // staging cleaned up
    }

    [Fact]
    public async Task DriveFailure_DoesNotInvalidateLocalBackup()
    {
        using var h = new BackupHarness { };
        h.Cloud.FailUpload = true;
        var b = await Create(h, "v1");
        Assert.Equal(BackupOverallStatus.PartiallySucceeded, b.OverallStatus);
        Assert.Equal(BackupDestinationStatus.Succeeded, b.LocalStatus);
        Assert.Equal(BackupDestinationStatus.Failed, b.GoogleDriveStatus);
        Assert.True(b.CanRestore);
        Assert.Contains("Drive", b.ErrorDetails);
    }

    [Fact]
    public async Task OnlyOneDestinationEnabled_IsHonoured_AndNoDestinationIsRejected()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        var s = (await svc.GetSettingsAsync()).Value;
        var req = new BackupSettingsRequest(s.Frequency, s.Mode, s.TimeOfDay, s.TimeZoneId, s.WeeklyDay, s.MonthlyDay, s.ThreeDayAnchor, true, false, 55, 120, null, true);
        Assert.True((await svc.UpdateSettingsAsync(req)).IsSuccess);
        var b = (await svc.CreateManualBackupAsync(new CreateBackupRequest(null, true))).Value;
        Assert.Equal(BackupDestinationStatus.NotRequested, b.GoogleDriveStatus);
        Assert.Equal(BackupOverallStatus.Succeeded, b.OverallStatus);
        Assert.True((await svc.UpdateSettingsAsync(req with { LocalEnabled = false, GoogleDriveEnabled = false })).IsFailure);
    }

    [Fact]
    public async Task Defaults_AreDailyAt0100Cairo_LocalAndDrive_Keep55()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var s = (await h.NewService(db).GetSettingsAsync()).Value;
        Assert.Equal(BackupFrequency.Daily, s.Frequency);
        Assert.Equal("01:00", s.TimeOfDay);
        Assert.Equal("Africa/Cairo", s.TimeZoneId);
        Assert.True(s.LocalEnabled && s.GoogleDriveEnabled);
        Assert.Equal(55, s.RetentionCount);
        Assert.NotNull(s.NextScheduledBackupUtc);
    }

    [Fact]
    public async Task ScheduledOccurrence_RunsOnce_AndSurvivesRestartWithoutDuplicates()
    {
        using var h = new BackupHarness();
        await using (var db = h.NewContext())
        {
            var svc = h.NewService(db);
            await svc.GetSettingsAsync();
            (await db.BackupSettings.SingleAsync()).EffectiveFromUtc = new DateTime(2026, 1, 1);
            await db.SaveChangesAsync();
            h.SetContent("v1");
            Assert.True(await svc.RunDueScheduledBackupAsync());
            Assert.False(await svc.RunDueScheduledBackupAsync()); // same occurrence, same process
        }
        // "restart": brand new context and service over the same persistent database
        await using (var db2 = h.NewContext())
        {
            Assert.False(await h.NewService(db2).RunDueScheduledBackupAsync());
            Assert.Equal(1, await db2.BackupRecords.CountAsync(x => x.Type == BackupType.Scheduled));
        }
        // next day's occurrence runs again exactly once
        h.Clock.Now = h.Clock.Now.AddDays(1);
        await using (var db3 = h.NewContext())
        {
            var svc = h.NewService(db3);
            Assert.True(await svc.RunDueScheduledBackupAsync());
            Assert.False(await svc.RunDueScheduledBackupAsync());
            Assert.Equal(2, await db3.BackupRecords.CountAsync(x => x.Type == BackupType.Scheduled));
        }
    }

    [Fact]
    public async Task SixHourlySchedule_RunsFourTimesInADay()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        var s = (await svc.GetSettingsAsync()).Value;
        await svc.UpdateSettingsAsync(new BackupSettingsRequest(BackupFrequency.EverySixHours, BackupMode.NativeSql, "01:00", "Africa/Cairo", DayOfWeek.Friday, 1, null, true, true, 55, 120, null, true));
        h.Clock.Now = new DateTime(2026, 6, 1, 0, 30, 0, DateTimeKind.Utc); // before first slot of the day after the settings change
        (await db.BackupSettings.SingleAsync()).EffectiveFromUtc = new DateTime(2026, 5, 31, 21, 0, 0, DateTimeKind.Utc);
        await db.SaveChangesAsync();
        var ran = 0;
        // Cairo (UTC+3 in June): slots at 01:00, 07:00, 13:00, 19:00 local = 22:00, 04:00, 10:00, 16:00 UTC
        foreach (var t in new[] { new DateTime(2026, 5, 31, 22, 1, 0), new DateTime(2026, 6, 1, 4, 1, 0), new DateTime(2026, 6, 1, 10, 1, 0), new DateTime(2026, 6, 1, 16, 1, 0), new DateTime(2026, 6, 1, 16, 30, 0) })
        {
            h.Clock.Now = DateTime.SpecifyKind(t, DateTimeKind.Utc);
            if (await svc.RunDueScheduledBackupAsync()) ran++;
        }
        Assert.Equal(4, ran);
    }

    [Fact]
    public async Task Restore_OldestOfThreeBackups_ById_RestoresExactlyThatContent()
    {
        using var h = new BackupHarness();
        var oldest = await Create(h, "CONTENT-ONE");
        var middle = await Create(h, "CONTENT-TWO");
        var newest = await Create(h, "CONTENT-THREE");
        Assert.True(oldest.CreatedAtUtc < middle.CreatedAtUtc && middle.CreatedAtUtc < newest.CreatedAtUtc);
        h.SetContent("LIVE-AFTER-ALL-BACKUPS");

        await using var db = h.NewContext();
        var svc = h.NewService(db);
        var result = await svc.RestoreAsync(oldest.Id, Confirm(oldest.Id));

        Assert.True(result.IsSuccess, result.IsFailure ? result.Error.Description : "");
        Assert.Equal(BackupRestoreStatus.Succeeded, result.Value.Status);
        Assert.Equal("CONTENT-ONE", h.ReadContent());
        Assert.NotNull(result.Value.SafetyBackupId);
        Assert.False(h.Maintenance.IsRestoring);

        // history survived (the restored file contains older history, the live one replaced it)
        await using var db2 = h.NewContext();
        var all = await db2.BackupRecords.ToListAsync();
        Assert.Contains(all, x => x.Id == oldest.Id);
        Assert.Contains(all, x => x.Id == middle.Id);
        Assert.Contains(all, x => x.Id == newest.Id);
        Assert.Contains(all, x => x.Type == BackupType.PreRestore && x.Id == result.Value.SafetyBackupId);
        Assert.Contains(await db2.BackupAuditEntries.ToListAsync(), a => a.Action == "RestoreSucceeded" && a.BackupId == oldest.Id);
        Assert.Contains(await db2.BackupRestoreOperations.ToListAsync(), o => o.BackupId == oldest.Id && o.Status == BackupRestoreStatus.Succeeded);

        // safety backup really holds the pre-restore state: restoring it brings the live content back
        await using var db3 = h.NewContext();
        var back = await h.NewService(db3).RestoreAsync(result.Value.SafetyBackupId!.Value, Confirm(result.Value.SafetyBackupId.Value));
        Assert.True(back.IsSuccess, back.IsFailure ? back.Error.Description : "");
        Assert.Equal("LIVE-AFTER-ALL-BACKUPS", h.ReadContent());
    }

    [Fact]
    public async Task Restore_FromDrive_WhenLocalCopyIsGone()
    {
        using var h = new BackupHarness();
        var a = await Create(h, "DRIVE-ONE");
        await Create(h, "DRIVE-TWO");
        foreach (var f in Directory.EnumerateFiles(h.Options.LocalRoot, "*", SearchOption.AllDirectories)) File.Delete(f);
        h.SetContent("LIVE");
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        Assert.True((await svc.RestoreAsync(a.Id, Confirm(a.Id, BackupRestoreSource.Local))).IsFailure); // local copy missing
        Assert.Equal("LIVE", h.ReadContent());
        var r = await svc.RestoreAsync(a.Id, Confirm(a.Id, BackupRestoreSource.GoogleDrive));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal("DRIVE-ONE", h.ReadContent());
    }

    [Fact]
    public async Task Restore_Refused_ForNonAdmin_WhenDisabled_AndWithWrongConfirmation()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "A");
        h.SetContent("LIVE");
        await using (var db = h.NewContext())
        {
            var r = await h.NewService(db, "Accountant").RestoreAsync(b.Id, Confirm(b.Id));
            Assert.True(r.IsFailure); Assert.Equal(ErrorTypeOf(r), "Forbidden");
        }
        await using (var db = h.NewContext())
        {
            var r = await h.NewService(db).RestoreAsync(b.Id, new RestoreBackupRequest(BackupRestoreSource.Local, "yes"));
            Assert.True(r.IsFailure); Assert.Equal("Backups.ConfirmationMismatch", r.Error.Code);
            var r2 = await h.NewService(db).RestoreAsync(b.Id, Confirm(Guid.NewGuid()));
            Assert.True(r2.IsFailure);
        }
        h.Options.RestoreEnabled = false;
        await using (var db = h.NewContext())
        {
            var r = await h.NewService(db).RestoreAsync(b.Id, Confirm(b.Id));
            Assert.Equal("Backups.RestoreDisabled", r.Error.Code);
        }
        Assert.Equal("LIVE", h.ReadContent());
        Assert.Equal(0, h.Engine.RestoreCalls);
    }

    private static string ErrorTypeOf(MiniErp.Application.Common.Results.Result r) => r.Error.Type.ToString();

    [Fact]
    public async Task Restore_Refused_ForWrongDatabase_AndTamperedFile()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "A");
        var c = await Create(h, "B");
        h.SetContent("LIVE");

        await using (var db = h.NewContext())
        {
            (await db.BackupRecords.FirstAsync(x => x.Id == b.Id)).DatabaseName = "SomeOtherDatabase";
            await db.SaveChangesAsync();
            var r = await h.NewService(db).RestoreAsync(b.Id, Confirm(b.Id));
            Assert.Equal("Backups.WrongDatabase", r.Error.Code);
        }
        var path = Directory.EnumerateFiles(h.Options.LocalRoot, $"*{c.Id.ToString("N")[..8]}*.bak.enc", SearchOption.AllDirectories).Single();
        var bytes = File.ReadAllBytes(path);
        bytes[^40] ^= 0xFF;
        File.WriteAllBytes(path, bytes);
        await using (var db = h.NewContext())
        {
            var r = await h.NewService(db).RestoreAsync(c.Id, Confirm(c.Id));
            Assert.Equal("Backups.IntegrityFailed", r.Error.Code);
        }
        Assert.Equal("LIVE", h.ReadContent());
        Assert.Equal(0, h.Engine.RestoreCalls);
    }

    [Fact]
    public async Task FailedRestore_RollsBackToTheSafetyBackup_AndKeepsHistory()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "OLD");
        h.SetContent("LIVE-BEFORE-RESTORE");
        h.Engine.FailRestoreTimes = 1; // the restore itself fails and damages the live database; the rollback works
        await using var db = h.NewContext();
        var r = await h.NewService(db).RestoreAsync(b.Id, Confirm(b.Id));
        Assert.True(r.IsSuccess);
        Assert.Equal(BackupRestoreStatus.FailedRolledBack, r.Value.Status);
        Assert.Equal("LIVE-BEFORE-RESTORE", h.ReadContent());
        await using var db2 = h.NewContext();
        Assert.Contains(await db2.BackupRecords.ToListAsync(), x => x.Id == b.Id);
        Assert.Contains(await db2.BackupAuditEntries.ToListAsync(), a => a.Action == "RestoreFailedRolledBack");
        Assert.False(h.Maintenance.IsRestoring);
    }

    [Fact]
    public async Task Restore_IsBlocked_WhileAnotherOperationRuns()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "A");
        using var held = h.Maintenance.TryBeginOperation();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        Assert.Equal("Backups.Busy", (await svc.RestoreAsync(b.Id, Confirm(b.Id))).Error.Code);
        Assert.Equal("Backups.Busy", (await svc.CreateManualBackupAsync(new CreateBackupRequest(null, true))).Error.Code);
    }

    [Fact]
    public async Task Retention_DeletesOldCopiesEverywhere_KeepsHistoryRow_AndNewestGood()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        await svc.GetSettingsAsync();
        var s = await db.BackupSettings.SingleAsync();
        s.RetentionCount = 2; s.EffectiveFromUtc = new DateTime(2026, 1, 1);
        await db.SaveChangesAsync();
        for (var i = 0; i < 4; i++)
        {
            h.Clock.Now = new DateTime(2026, 6, 1, 10, 0, 0, DateTimeKind.Utc).AddDays(i);
            Assert.True(await svc.RunDueScheduledBackupAsync());
        }
        var rows = await db.BackupRecords.AsNoTracking().OrderBy(x => x.CreatedAtUtc).ToListAsync();
        Assert.Equal(4, rows.Count); // history never deleted
        Assert.All(rows.Take(2), r => { Assert.Equal(BackupDestinationStatus.Deleted, r.LocalStatus); Assert.Equal(BackupDestinationStatus.Deleted, r.GoogleDriveStatus); });
        Assert.All(rows.Skip(2), r => { Assert.Equal(BackupDestinationStatus.Succeeded, r.LocalStatus); Assert.Equal(BackupDestinationStatus.Succeeded, r.GoogleDriveStatus); });
        Assert.Equal(2, h.Cloud.Files.Count);
        Assert.Equal(2, Directory.EnumerateFiles(h.Options.LocalRoot, "*.bak.enc", SearchOption.AllDirectories).Count());
        Assert.Equal(2, await db.BackupAuditEntries.CountAsync(a => a.Action == "RetentionDeleted"));
    }

    [Fact]
    public async Task History_FiltersSortsPagesAndSearches()
    {
        using var h = new BackupHarness();
        for (var i = 0; i < 5; i++) await Create(h, "c" + i, "n");
        h.Cloud.FailUpload = true;
        await Create(h, "fail-drive");
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        var p1 = (await svc.GetHistoryAsync(new PaginationRequest { PageNumber = 1, PageSize = 4 }, new BackupHistoryFilter())).Value;
        Assert.Equal(6, p1.TotalCount); Assert.Equal(2, p1.TotalPages); Assert.Equal(4, p1.Items.Count);
        Assert.True(p1.Items[0].CreatedAtUtc > p1.Items[1].CreatedAtUtc);
        var partial = (await svc.GetHistoryAsync(new PaginationRequest(), new BackupHistoryFilter { Status = BackupOverallStatus.PartiallySucceeded })).Value;
        Assert.Single(partial.Items);
        var asc = (await svc.GetHistoryAsync(new PaginationRequest(), new BackupHistoryFilter { SortBy = "createdAt", Descending = false })).Value;
        Assert.True(asc.Items[0].CreatedAtUtc < asc.Items[1].CreatedAtUtc);
        var id = asc.Items[2].Id;
        Assert.Single((await svc.GetHistoryAsync(new PaginationRequest(), new BackupHistoryFilter { Search = id.ToString() })).Value.Items);
    }

    [Fact]
    public async Task Reindex_RecoversRecordsFromManifests_AfterHistoryIsLost()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "A");
        await using var db = h.NewContext();
        await db.BackupRecords.ExecuteDeleteAsync();
        var svc = h.NewService(db);
        Assert.Equal(1, await svc.ReindexFromManifestsAsync());
        var r = (await svc.GetByIdAsync(b.Id)).Value;
        Assert.Equal(b.Sha256, r.Sha256);
        Assert.True(r.CanRestore);
    }

    [Fact]
    public async Task PeriodicTestRestore_RunsOnce_AndMarksBackup()
    {
        using var h = new BackupHarness();
        var b = await Create(h, "A");
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        Assert.True(await svc.RunPeriodicTestRestoreAsync());
        Assert.False(await svc.RunPeriodicTestRestoreAsync());
        Assert.Equal(BackupVerificationStatus.TestRestored, (await svc.GetByIdAsync(b.Id)).Value.VerificationStatus);
    }

    [Fact]
    public async Task InterruptedBackup_IsMarkedFailed_OnNextTick()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        await svc.GetSettingsAsync();
        db.BackupRecords.Add(new BackupRecord { DatabaseName = "MiniErp_Test", FileName = "x", OverallStatus = BackupOverallStatus.Running, LocalStatus = BackupDestinationStatus.Pending, CreatedAtUtc = h.Clock.Now });
        await db.SaveChangesAsync();
        await svc.RunDueScheduledBackupAsync();
        Assert.Equal(BackupOverallStatus.Failed, (await db.BackupRecords.SingleAsync(x => x.FileName == "x")).OverallStatus);
    }

    private static async Task AddUser(BackupHarness h, string name, string hash, Guid? id = null)
    {
        await using var db = h.NewContext();
        db.Set<ApplicationUser>().Add(new ApplicationUser { Id = id ?? Guid.NewGuid(), UserName = name, NormalizedUserName = name.ToUpperInvariant(), Email = name + "@x.test", PasswordHash = hash, SecurityStamp = "stamp-" + hash });
        await db.SaveChangesAsync();
    }

    private static async Task<ApplicationUser?> UserByName(BackupHarness h, string name)
    {
        await using var db = h.NewContext();
        return await db.Set<ApplicationUser>().AsNoTracking().FirstOrDefaultAsync(u => u.UserName == name);
    }

    private static async Task<(BackupHarness h, Guid backupId)> OldPasswordScenario()
    {
        var h = new BackupHarness();
        await AddUser(h, "alice", "OLD-ALICE-HASH");
        await AddUser(h, "bob", "OLD-BOB-HASH");
        var b = await Create(h, "v1");
        // after the backup: alice rotates her password, bob is removed, carol joins
        await using (var db = h.NewContext())
        {
            await db.Set<ApplicationUser>().Where(u => u.UserName == "alice").ExecuteUpdateAsync(x => x.SetProperty(u => u.PasswordHash, "NEW-ALICE-HASH").SetProperty(u => u.SecurityStamp, "new-stamp"));
            await db.Set<ApplicationUser>().Where(u => u.UserName == "bob").ExecuteDeleteAsync();
        }
        await AddUser(h, "carol", "CAROL-HASH");
        return (h, b.Id);
    }

    [Fact]
    public async Task Restore_KeepCurrent_OldPasswordsDoNotComeBack_BackupOnlyUsersLocked_LiveOnlyUsersReported()
    {
        var (h, id) = await OldPasswordScenario();
        using var _ = h;
        await using var db = h.NewContext();
        var r = await h.NewService(db).RestoreAsync(id, Confirm(id));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal(BackupRestoreStatus.Succeeded, r.Value.Status);

        var alice = await UserByName(h, "alice");
        Assert.Equal("NEW-ALICE-HASH", alice!.PasswordHash);          // the old password hash did NOT return
        Assert.NotEqual("new-stamp", alice.SecurityStamp);             // sessions are still revoked (stamp rotated after the merge)
        var bob = await UserByName(h, "bob");
        Assert.NotNull(bob);                                           // came back from the backup...
        Assert.True(bob!.LockoutEnabled);
        Assert.True(bob.LockoutEnd > DateTimeOffset.UtcNow.AddYears(50)); // ...but cannot sign in until an admin resets him
        Assert.Null(await UserByName(h, "carol"));                     // removed by the restore, and reported:
        await using var db2 = h.NewContext();
        var op = await db2.BackupRestoreOperations.SingleAsync(o => o.BackupId == id && o.Status == BackupRestoreStatus.Succeeded);
        Assert.Contains("carol", op.Details);
        Assert.Contains("bob", op.Details);
        Assert.DoesNotContain("HASH", op.Details);                     // never writes credential values to history
    }

    [Fact]
    public async Task Restore_FromFile_TakesLoginsFromTheBackup_ButStillRevokesSessions()
    {
        var (h, id) = await OldPasswordScenario();
        using var _ = h;
        await using var db = h.NewContext();
        var r = await h.NewService(db).RestoreAsync(id, Confirm(id) with { CredentialMode = RestoreCredentialMode.FromFile });
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        var alice = await UserByName(h, "alice");
        Assert.Equal("OLD-ALICE-HASH", alice!.PasswordHash);
        Assert.NotEqual("stamp-OLD-ALICE-HASH", alice.SecurityStamp);
        Assert.False((await UserByName(h, "bob"))!.LockoutEnd.HasValue);
    }

    private static async Task<string> CopyOfBackupFile(BackupHarness h, Guid id)
    {
        await using var db = h.NewContext();
        var d = await h.NewService(db).GetDownloadAsync(id);
        Assert.True(d.IsSuccess);
        var p = Path.Combine(Path.GetTempPath(), "upload-test-" + Guid.NewGuid().ToString("N") + ".enc");
        File.Copy(d.Value.AbsolutePath, p);
        return p;
    }

    private static RestoreUploadRequest UploadReq(RestoreCredentialMode m = RestoreCredentialMode.KeepCurrent) =>
        new(BackupService.UploadPhraseFor("MiniErp_Test"), m);

    private static IEnumerable<string> Leftovers(BackupHarness h) =>
        Directory.Exists(h.Dir) ? Directory.EnumerateFiles(h.Dir, "*", SearchOption.AllDirectories)
            .Where(f => f.Contains("staging") || f.Contains("upload-") || f.EndsWith(".bak") || f.Contains("restore-") || f.Contains("rollback-")) : [];

    [Fact]
    public async Task UploadRestore_FromAnotherEnvironment_WithItsKey_RestoresIt_KeepsSafetyBackup_AndLeavesNoFilesBehind()
    {
        using var a = new BackupHarness();
        using var b = new BackupHarness();
        Assert.NotEqual(a.KeyBase64, b.KeyBase64);
        await AddUser(a, "alice", "A-ALICE-HASH");
        var rec = await Create(a, "ENV-A-DATA");
        await AddUser(b, "alice-b", "B-HASH");
        b.SetContent("ENV-B-LIVE");
        var upload = await CopyOfBackupFile(a, rec.Id);

        await using var db = b.NewContext();
        var r = await b.NewService(db).RestoreFromUploadAsync(upload, Convert.FromBase64String(a.KeyBase64), UploadReq(RestoreCredentialMode.FromFile));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal(BackupRestoreStatus.Succeeded, r.Value.Status);
        Assert.Equal("ENV-A-DATA", b.ReadContent());
        Assert.Equal("A-ALICE-HASH", (await UserByName(b, "alice"))!.PasswordHash); // FromFile: logins come from the file
        Assert.False(File.Exists(upload));                                           // uploaded file deleted
        var left = Leftovers(b).Where(f => f.EndsWith(".bak") || f.Contains("upload-") || f.Contains("restore-") || f.Contains("rollback-")).ToList(); Assert.True(left.Count == 0, string.Join(" ; ", left));
        Assert.NotNull(r.Value.SafetyBackupId);
        // the safety backup (made with B's own key) brings B back
        await using var db2 = b.NewContext();
        var back = await b.NewService(db2).RestoreAsync(r.Value.SafetyBackupId!.Value, Confirm(r.Value.SafetyBackupId.Value));
        Assert.True(back.IsSuccess, back.IsFailure ? back.Error.Description : "");
        Assert.Equal("ENV-B-LIVE", b.ReadContent());
    }

    [Fact]
    public async Task UploadRestore_KeepCurrent_KeepsThisEnvironmentsPasswords()
    {
        using var a = new BackupHarness();
        using var b = new BackupHarness();
        var idA = Guid.NewGuid();
        await AddUser(a, "shared", "FILE-HASH", idA);
        var rec = await Create(a, "ENV-A-DATA");
        await AddUser(b, "shared", "LIVE-HASH", idA);
        var upload = await CopyOfBackupFile(a, rec.Id);
        await using var db = b.NewContext();
        var r = await b.NewService(db).RestoreFromUploadAsync(upload, Convert.FromBase64String(a.KeyBase64), UploadReq());
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal("LIVE-HASH", (await UserByName(b, "shared"))!.PasswordHash);
    }

    [Fact]
    public async Task UploadRestore_Refused_WrongKey_WrongPhrase_NotABackup_Disabled_NonAdmin_AndNothingChanges()
    {
        using var a = new BackupHarness();
        using var b = new BackupHarness();
        var rec = await Create(a, "ENV-A-DATA");
        b.SetContent("ENV-B-LIVE");
        var wrongKey = Convert.FromBase64String(b.KeyBase64);
        var goodKey = () => Convert.FromBase64String(a.KeyBase64);

        var up1 = await CopyOfBackupFile(a, rec.Id);
        await using (var db = b.NewContext())
        {
            var r = await b.NewService(db).RestoreFromUploadAsync(up1, wrongKey, UploadReq());
            Assert.True(r.IsFailure);
            Assert.False(File.Exists(up1));
        }
        var up2 = await CopyOfBackupFile(a, rec.Id);
        await using (var db = b.NewContext())
            Assert.True((await b.NewService(db).RestoreFromUploadAsync(up2, goodKey(), new RestoreUploadRequest("nope"))).IsFailure);
        Assert.False(File.Exists(up2));

        var junk = Path.Combine(Path.GetTempPath(), "upload-test-" + Guid.NewGuid().ToString("N") + ".enc");
        await File.WriteAllTextAsync(junk, "this is not a backup");
        await using (var db = b.NewContext())
            Assert.True((await b.NewService(db).RestoreFromUploadAsync(junk, goodKey(), UploadReq())).IsFailure);
        Assert.False(File.Exists(junk));

        var up3 = await CopyOfBackupFile(a, rec.Id);
        await using (var db = b.NewContext())
            Assert.True((await b.NewService(db, "User").RestoreFromUploadAsync(up3, goodKey(), UploadReq())).IsFailure);
        Assert.False(File.Exists(up3));

        // a tampered file fails authentication
        var up4 = await CopyOfBackupFile(a, rec.Id);
        var bytes = await File.ReadAllBytesAsync(up4); bytes[^20] ^= 0x55; await File.WriteAllBytesAsync(up4, bytes);
        await using (var db = b.NewContext())
            Assert.True((await b.NewService(db).RestoreFromUploadAsync(up4, goodKey(), UploadReq())).IsFailure);

        Assert.Equal("ENV-B-LIVE", b.ReadContent());   // nothing ever changed
        Assert.Empty(Leftovers(b).Where(f => f.EndsWith(".bak") || f.Contains("upload-")));

        using var off = new BackupHarness(restoreEnabled: false);
        var up5 = await CopyOfBackupFile(a, rec.Id);
        await using var dbo = off.NewContext();
        Assert.True((await off.NewService(dbo).RestoreFromUploadAsync(up5, goodKey(), UploadReq())).IsFailure);
    }

    // ------------------------------------------------------------ logical engine (real dump/restore code on SQLite)

    private static async Task<(BackupHarness h, Guid id)> LogicalScenario()
    {
        var h = new BackupHarness(logical: true);
        await AddUser(h, "alice", "OLD-ALICE-HASH");
        await AddUser(h, "bob", "OLD-BOB-HASH");
        var b = await Create(h, "v1");
        await using (var db = h.NewContext())
        {
            await db.Set<ApplicationUser>().Where(u => u.UserName == "alice").ExecuteUpdateAsync(x => x.SetProperty(u => u.PasswordHash, "NEW-ALICE-HASH").SetProperty(u => u.SecurityStamp, "new-stamp"));
            await db.Set<ApplicationUser>().Where(u => u.UserName == "bob").ExecuteDeleteAsync();
        }
        await AddUser(h, "carol", "CAROL-HASH");
        return (h, b.Id);
    }

    [Fact]
    public async Task Logical_Restore_ById_RestoresRows_KeepsCurrentLogins_RevokesSessions()
    {
        var (h, id) = await LogicalScenario();
        using var _ = h;
        await using var db = h.NewContext();
        var r = await h.NewService(db).RestoreAsync(id, Confirm(id));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal(BackupRestoreStatus.Succeeded, r.Value.Status);
        var alice = await UserByName(h, "alice");
        Assert.Equal("NEW-ALICE-HASH", alice!.PasswordHash);
        Assert.NotEqual("new-stamp", alice.SecurityStamp);
        var bob = await UserByName(h, "bob");
        Assert.NotNull(bob);
        Assert.True(bob!.LockoutEnd > DateTimeOffset.UtcNow.AddYears(50));
        Assert.Null(await UserByName(h, "carol"));
        Assert.Empty(Leftovers(h).Where(f => f.EndsWith(".bak") || f.Contains("restore-") || f.Contains("rollback-")));
        // the safety backup brings the pre-restore state back
        await using var db2 = h.NewContext();
        var back = await h.NewService(db2).RestoreAsync(r.Value.SafetyBackupId!.Value, Confirm(r.Value.SafetyBackupId.Value));
        Assert.True(back.IsSuccess, back.IsFailure ? back.Error.Description : "");
        Assert.NotNull(await UserByName(h, "carol"));
        Assert.Null(await UserByName(h, "bob"));
    }

    [Fact]
    public async Task Logical_Restore_FromFile_TakesOldLogins()
    {
        var (h, id) = await LogicalScenario();
        using var _ = h;
        await using var db = h.NewContext();
        var r = await h.NewService(db).RestoreAsync(id, Confirm(id) with { CredentialMode = RestoreCredentialMode.FromFile });
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal("OLD-ALICE-HASH", (await UserByName(h, "alice"))!.PasswordHash);
    }

    [Fact]
    public async Task Logical_UploadRestore_CrossEnvironment_WithItsKey_Works_AndLeavesNoFiles()
    {
        using var a = new BackupHarness(logical: true);
        using var b = new BackupHarness(logical: true);
        await AddUser(a, "alice", "A-ALICE-HASH");
        await AddUser(a, "zed", "A-ZED-HASH");
        var rec = await Create(a, "x");
        await AddUser(b, "bee", "B-HASH");
        var upload = await CopyOfBackupFile(a, rec.Id);
        await using var db = b.NewContext();
        var r = await b.NewService(db).RestoreFromUploadAsync(upload, Convert.FromBase64String(a.KeyBase64), UploadReq(RestoreCredentialMode.FromFile));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal("A-ALICE-HASH", (await UserByName(b, "alice"))!.PasswordHash);
        Assert.NotNull(await UserByName(b, "zed"));
        Assert.Null(await UserByName(b, "bee"));
        Assert.False(File.Exists(upload));
        Assert.Empty(Leftovers(b).Where(f => f.EndsWith(".bak") || f.Contains("upload-") || f.Contains("restore-") || f.Contains("rollback-")));
    }

    private static async Task<string> DumpPath(BackupHarness h, string dir)
    {
        var p = Path.Combine(dir, "dump-" + Guid.NewGuid().ToString("N") + ".gz");
        await h.Active.BackupAsync("MiniErp_Test", p, default);
        return p;
    }

    private static string EditDump(string path, Func<List<string>, List<string>> edit)
    {
        List<string> lines;
        using (var f = File.OpenRead(path))
        using (var g = new System.IO.Compression.GZipStream(f, System.IO.Compression.CompressionMode.Decompress))
        using (var r = new StreamReader(g)) lines = r.ReadToEnd().Split('\n', StringSplitOptions.RemoveEmptyEntries).ToList();
        lines = edit(lines);
        var outp = path + ".edited";
        using (var f = File.Create(outp))
        using (var g = new System.IO.Compression.GZipStream(f, System.IO.Compression.CompressionLevel.Fastest))
        using (var w = new StreamWriter(g)) foreach (var l in lines) w.Write(l + "\n");
        return outp;
    }

    [Fact]
    public async Task Logical_Engine_RefusesDumpsOfAnotherSchema_AndTamperedFiles_BeforeChangingAnything()
    {
        using var h = new BackupHarness(logical: true);
        await AddUser(h, "alice", "ALICE-HASH");
        var good = await DumpPath(h, h.Dir);
        await AddUser(h, "later", "LATER-HASH");

        // a table is missing from the file
        var noTable = EditDump(good, ls => { var i = ls.FindIndex(l => l.Contains("\"kind\":\"table\"")); var j = ls.FindIndex(i + 1, l => l.Contains("\"kind\":\"table\"")); ls.RemoveRange(i, j - i); return ls; });
        Assert.StartsWith("The backup was made by a different version", (await h.Active.VerifyAsync(noTable, default)).Detail);
        await Assert.ThrowsAnyAsync<Exception>(() => h.Active.RestoreAsync("MiniErp_Test", noTable, default));
        Assert.NotNull(await UserByName(h, "later"));

        // a column is renamed
        var badCol = EditDump(good, ls => { var i = ls.FindIndex(l => l.Contains("\"kind\":\"table\"")); ls[i] = ls[i].Replace("\"Id\"", "\"IdX\""); return ls; });
        Assert.False((await h.Active.VerifyAsync(badCol, default)).Readable);
        await Assert.ThrowsAnyAsync<Exception>(() => h.Active.RestoreAsync("MiniErp_Test", badCol, default));

        // truncated (no end marker) and a corrupt row: rolled back, live data untouched
        var trunc = EditDump(good, ls => ls.Where(l => !l.Contains("\"kind\":\"end\"")).ToList());
        await Assert.ThrowsAnyAsync<Exception>(() => h.Active.RestoreAsync("MiniErp_Test", trunc, default));
        var badRow = EditDump(good, ls => { var i = ls.FindLastIndex(l => l.Contains("\"kind\":\"row\"")); ls[i] = "{\"kind\":\"row\",\"v\":[1"; return ls; });
        await Assert.ThrowsAnyAsync<Exception>(() => h.Active.RestoreAsync("MiniErp_Test", badRow, default));
        Assert.NotNull(await UserByName(h, "later"));
        Assert.NotNull(await UserByName(h, "alice"));
    }

    [Fact]
    public async Task Router_Sniffs_LogicalFiles_ByContent()
    {
        using var h = new BackupHarness(logical: true);
        var p = await DumpPath(h, h.Dir);
        Assert.True(LogicalDump.LooksLikeLogicalDump(p));
        var junk = Path.Combine(h.Dir, "j.bak"); File.WriteAllText(junk, "MSSQL");
        Assert.False(LogicalDump.LooksLikeLogicalDump(junk));
    }

    private static async Task GrantAccess(BackupHarness h, string user, string role, int companyId)
    {
        await using var db = h.NewContext();
        var u = await db.Set<ApplicationUser>().FirstAsync(x => x.UserName == user);
        var r = await db.Roles.FirstOrDefaultAsync(x => x.NormalizedName == role.ToUpperInvariant());
        if (r is null) { r = new Microsoft.AspNetCore.Identity.IdentityRole<Guid> { Id = Guid.NewGuid(), Name = role, NormalizedName = role.ToUpperInvariant() }; db.Roles.Add(r); }
        db.Set<Microsoft.AspNetCore.Identity.IdentityUserRole<Guid>>().Add(new() { UserId = u.Id, RoleId = r.Id });
        if (!await db.Companies.AnyAsync(c => c.Id == companyId))
            await db.Database.ExecuteSqlRawAsync($"INSERT INTO Companies (Id, Name, Address, CommercialRegister, TaxNumber, ManagerName, IsActive, RowVersion, CreatedById, CreatedOn, CreatedByPc, IsDeleted) VALUES ({companyId}, 'C{companyId}', '', 'CR{companyId}', 'TX{companyId}', '', 1, x'00', 'test', '2026-01-01', 'pc', 0)");
        db.UserCompanies.Add(new MiniErp.Infrastructure.Identity.UserCompany { UserId = u.Id, CompanyId = companyId });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Restore_KeepCurrent_DoesNotBringBackRemovedRolesOrCompanyAccess_AndDoesNotGrantNewOnes()
    {
        using var h = new BackupHarness(logical: true);
        await AddUser(h, "dina", "H1");
        await AddUser(h, "omar", "H2");
        await GrantAccess(h, "dina", "Admin", 1);
        await GrantAccess(h, "dina", "Accountant", 2);
        var b = await Create(h, "x");
        // after the backup: dina is demoted and loses company 2; omar gets a role and company he did not have in the backup
        await using (var db = h.NewContext())
        {
            var dina = await db.Set<ApplicationUser>().FirstAsync(u => u.UserName == "dina");
            await db.Set<Microsoft.AspNetCore.Identity.IdentityUserRole<Guid>>().Where(r => r.UserId == dina.Id).ExecuteDeleteAsync();
            await db.UserCompanies.Where(c => c.UserId == dina.Id && c.CompanyId == 2).ExecuteDeleteAsync();
        }
        await GrantAccess(h, "omar", "Accountant", 1);
        await using var db2 = h.NewContext();
        var r = await h.NewService(db2).RestoreAsync(b.Id, Confirm(b.Id));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        await using var chk = h.NewContext();
        var d = await chk.Set<ApplicationUser>().AsNoTracking().FirstAsync(u => u.UserName == "dina");
        var o = await chk.Set<ApplicationUser>().AsNoTracking().FirstAsync(u => u.UserName == "omar");
        Assert.Empty(await chk.Set<Microsoft.AspNetCore.Identity.IdentityUserRole<Guid>>().Where(x => x.UserId == d.Id).ToListAsync()); // demotion stayed
        Assert.Equal([1], await chk.UserCompanies.Where(c => c.UserId == d.Id).Select(c => c.CompanyId).ToListAsync());                // removed company stayed removed
        Assert.Single(await chk.Set<Microsoft.AspNetCore.Identity.IdentityUserRole<Guid>>().Where(x => x.UserId == o.Id).ToListAsync()); // current access kept
        Assert.Equal([1], await chk.UserCompanies.Where(c => c.UserId == o.Id).Select(c => c.CompanyId).ToListAsync());
    }

    [Fact]
    public async Task Restore_FromFile_IsRefused_WhenNotAllowedOnThisServer_AndNothingChanges()
    {
        using var h = new BackupHarness(logical: true, allowFromFile: false);
        await AddUser(h, "alice", "ALICE-HASH");
        var b = await Create(h, "x");
        await AddUser(h, "later", "L");
        await using var db = h.NewContext();
        var r = await h.NewService(db).RestoreAsync(b.Id, Confirm(b.Id) with { CredentialMode = RestoreCredentialMode.FromFile });
        Assert.True(r.IsFailure);
        Assert.Equal("Backups.FromFileDisabled", r.Error.Code);
        Assert.NotNull(await UserByName(h, "later"));
        var ok = await h.NewService(db).RestoreAsync(b.Id, Confirm(b.Id));   // KeepCurrent still works
        Assert.True(ok.IsSuccess, ok.IsFailure ? ok.Error.Description : "");
    }
}
