using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Tests.Backups;

public sealed class BackupScheduleTests
{
    private static BackupSettings S(BackupFrequency f, string time = "01:00", string zone = "Africa/Cairo") => new()
    {
        Frequency = f, TimeOfDay = TimeSpan.Parse(time), TimeZoneId = zone, ThreeDayAnchor = new DateOnly(2026, 1, 1), WeeklyDay = DayOfWeek.Friday, MonthlyDay = 1,
    };

    private static DateTime Utc(int y, int m, int d, int h, int mi = 0) => new(y, m, d, h, mi, 0, DateTimeKind.Utc);

    [Fact]
    public void SixHourly_GivesFourSlotsPerDay_AndCorrectNext()
    {
        var s = S(BackupFrequency.EverySixHours);
        var zone = BackupScheduleCalculator.ResolveZone(s.TimeZoneId);
        Assert.Equal(4, BackupScheduleCalculator.OccurrencesOnLocalDay(s, zone, new DateOnly(2026, 6, 1)).Count);
        Assert.Equal(Utc(2026, 6, 1, 10), BackupScheduleCalculator.NextOccurrenceUtc(s, Utc(2026, 6, 1, 4)));
        Assert.Equal(Utc(2026, 6, 1, 4), BackupScheduleCalculator.NextOccurrenceUtc(s, Utc(2026, 6, 1, 3, 59)));
    }

    [Fact]
    public void Daily_UsesCairoWallClock_AcrossDstChange()
    {
        var s = S(BackupFrequency.Daily);
        Assert.Equal(Utc(2026, 1, 3, 23), BackupScheduleCalculator.NextOccurrenceUtc(s, Utc(2026, 1, 3, 12)));   // UTC+2 in winter
        Assert.Equal(Utc(2026, 6, 1, 22), BackupScheduleCalculator.NextOccurrenceUtc(s, Utc(2026, 6, 1, 12)));   // UTC+3 in summer
    }

    [Fact]
    public void EveryThreeDays_Weekly_Monthly()
    {
        Assert.Equal(Utc(2026, 1, 3, 23), BackupScheduleCalculator.NextOccurrenceUtc(S(BackupFrequency.EveryThreeDays), Utc(2026, 1, 2, 5)));
        Assert.Equal(Utc(2026, 6, 4, 22), BackupScheduleCalculator.NextOccurrenceUtc(S(BackupFrequency.Weekly), Utc(2026, 6, 1, 8)));
        var m = S(BackupFrequency.Monthly); m.MonthlyDay = 31;
        Assert.Equal(Utc(2026, 2, 27, 23), BackupScheduleCalculator.NextOccurrenceUtc(m, Utc(2026, 2, 10, 0))); // Feb has 28 days: last day
    }

    [Fact]
    public void EveryThreeDays_RunsEveryThirdLocalDay()
    {
        var s = S(BackupFrequency.EveryThreeDays);
        var a = BackupScheduleCalculator.NextOccurrenceUtc(s, Utc(2026, 3, 1, 0));
        var b = BackupScheduleCalculator.NextOccurrenceUtc(s, a);
        Assert.Equal(3, (b - a).TotalDays, 0.05);
    }

    [Fact]
    public void LatestOccurrence_IsStableInsideTheSameSlot()
    {
        var s = S(BackupFrequency.Daily);
        var a = BackupScheduleCalculator.LatestOccurrenceAtOrBeforeUtc(s, Utc(2026, 6, 1, 23));
        var b = BackupScheduleCalculator.LatestOccurrenceAtOrBeforeUtc(s, Utc(2026, 6, 2, 20));
        Assert.Equal(a, b);
        Assert.Equal(Utc(2026, 6, 1, 22), a);
    }

    [Fact]
    public void DstGap_StillProducesOneOccurrencePerDay()
    {
        var s = S(BackupFrequency.Daily, "01:30", "Europe/London"); // 2026-03-29 01:30 does not exist in London
        var zone = BackupScheduleCalculator.ResolveZone(s.TimeZoneId);
        Assert.Single(BackupScheduleCalculator.OccurrencesOnLocalDay(s, zone, new DateOnly(2026, 3, 29)));
        Assert.Single(BackupScheduleCalculator.OccurrencesOnLocalDay(s, zone, new DateOnly(2026, 10, 25))); // ambiguous hour in autumn
    }

    [Fact]
    public void Retention_SixHourlyHasItsOwnPolicy_NeverDeletesNewestGood_AndSkipsManual()
    {
        var s = new BackupSettings { RetentionCount = 2, SixHourlyRetentionCount = 3, LocalEnabled = true, GoogleDriveEnabled = false };
        var now = Utc(2026, 6, 10, 0);
        BackupRecord R(int i, BackupFrequency f, BackupType t = BackupType.Scheduled) => new()
        {
            Id = Guid.NewGuid(), CreatedAtUtc = now.AddHours(-i), Frequency = f, Type = t, OverallStatus = BackupOverallStatus.Succeeded,
            LocalStatus = BackupDestinationStatus.Succeeded, VerificationStatus = BackupVerificationStatus.Verified,
        };
        var six = Enumerable.Range(0, 6).Select(i => R(i, BackupFrequency.EverySixHours)).ToList();
        var daily = Enumerable.Range(0, 4).Select(i => R(i * 24 + 100, BackupFrequency.Daily)).ToList();
        var manual = Enumerable.Range(0, 3).Select(i => R(i + 500, BackupFrequency.Daily, BackupType.Manual)).ToList();
        var plan = BackupRetentionPlanner.Plan(s, six.Concat(daily).Concat(manual).ToList(), now);
        var ids = plan.Select(p => p.BackupId).ToHashSet();
        Assert.Equal(3, six.Count(x => ids.Contains(x.Id)));   // 6 kept 3
        Assert.Equal(2, daily.Count(x => ids.Contains(x.Id))); // 4 keep 2
        Assert.DoesNotContain(manual, x => ids.Contains(x.Id));
        Assert.False(ids.Contains(six[0].Id));
    }

    [Fact]
    public void Retention_DoesNothing_WhenNewestScheduledBackupIsMissingACopy()
    {
        var s = new BackupSettings { RetentionCount = 1, LocalEnabled = true, GoogleDriveEnabled = true };
        var now = Utc(2026, 6, 10, 0);
        BackupRecord R(int i, BackupDestinationStatus drive) => new()
        {
            Id = Guid.NewGuid(), CreatedAtUtc = now.AddDays(-i), Frequency = BackupFrequency.Daily, Type = BackupType.Scheduled,
            OverallStatus = i == 0 ? BackupOverallStatus.PartiallySucceeded : BackupOverallStatus.Succeeded,
            LocalStatus = BackupDestinationStatus.Succeeded, GoogleDriveStatus = drive, VerificationStatus = BackupVerificationStatus.Verified,
        };
        var list = new[] { R(0, BackupDestinationStatus.Failed), R(1, BackupDestinationStatus.Succeeded), R(2, BackupDestinationStatus.Succeeded) };
        Assert.Empty(BackupRetentionPlanner.Plan(s, list, now));
    }
}
