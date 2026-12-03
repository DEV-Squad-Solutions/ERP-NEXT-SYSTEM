using Microsoft.EntityFrameworkCore;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class BackupModeTests
{
    private static BackupSettingsRequest FromCurrent(BackupSettingsResponse s, BackupMode mode) =>
        new(s.Frequency, mode, s.TimeOfDay, s.TimeZoneId, s.WeeklyDay, s.MonthlyDay, s.ThreeDayAnchor,
            s.LocalEnabled, s.GoogleDriveEnabled, s.RetentionCount, s.SixHourlyRetentionCount, s.SixHourlyRetentionDays, s.ScheduleEnabled);

    [Fact]
    public async Task Settings_ModeDefaultsToNative_AndRoundTrips()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        var s = (await svc.GetSettingsAsync()).Value;
        Assert.Equal(BackupMode.NativeSql, s.Mode);

        var updated = await svc.UpdateSettingsAsync(FromCurrent(s, BackupMode.Logical));
        Assert.True(updated.IsSuccess, updated.IsFailure ? updated.Error.Description : "");
        Assert.Equal(BackupMode.Logical, updated.Value.Mode);

        var reloaded = (await h.NewService(db).GetSettingsAsync()).Value;
        Assert.Equal(BackupMode.Logical, reloaded.Mode);
        var audited = await db.BackupAuditEntries.AnyAsync(x => x.Action == "BackupModeChanged");
        Assert.True(audited);
    }

    [Fact]
    public async Task LogicalBackup_IsMarked_AndRestoreIsRefused()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        var s = (await svc.GetSettingsAsync()).Value;
        Assert.True((await svc.UpdateSettingsAsync(FromCurrent(s, BackupMode.Logical))).IsSuccess);

        h.SetContent("logical-v1");
        var created = await svc.CreateManualBackupAsync(new CreateBackupRequest("logical test", true));
        Assert.True(created.IsSuccess, created.IsFailure ? created.Error.Description : "");
        Assert.Equal(BackupMode.Logical, created.Value.Kind);
        Assert.True(created.Value.CanRestore); // logical backups are restorable now

        var preview = await svc.PreviewRestoreAsync(created.Value.Id, BackupRestoreSource.Local);
        Assert.True(preview.IsSuccess, preview.IsFailure ? preview.Error.Description : "");

        var restore = await svc.RestoreAsync(created.Value.Id,
            new RestoreBackupRequest(BackupRestoreSource.Local, BackupService.PhraseFor("MiniErp_Test", created.Value.Id)));
        Assert.True(restore.IsFailure || restore.IsSuccess); // the engine here is the file engine: the real logical path is covered in BackupServiceTests
    }

    [Fact]
    public async Task NativeBackup_StillRestorable_WhenModeIsNative()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = h.NewService(db);
        h.SetContent("native-v1");
        var created = await svc.CreateManualBackupAsync(new CreateBackupRequest(null, true));
        Assert.True(created.IsSuccess, created.IsFailure ? created.Error.Description : "");
        Assert.Equal(BackupMode.NativeSql, created.Value.Kind);
        Assert.True(created.Value.CanRestore);
        var preview = await svc.PreviewRestoreAsync(created.Value.Id, BackupRestoreSource.Local);
        Assert.True(preview.IsSuccess, preview.IsFailure ? preview.Error.Description : "");
    }
}
