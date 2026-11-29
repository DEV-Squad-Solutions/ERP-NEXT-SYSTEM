using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Application.Features.Backups;

public sealed record BackupRetentionDecision(Guid BackupId, string Reason);

/// <summary>
/// Decides which backups retention may delete. Pure, no I/O.
/// Rules: 6-hourly backups have their own policy (count, optional days) and are never counted
/// together with daily/3-day/weekly/monthly backups. Manual and pre-restore backups are never
/// deleted automatically. The newest known-good backup is never deleted. Nothing is deleted
/// while the newest scheduled backup is missing a copy on an enabled destination. Backups that
/// are running, failed (kept for diagnosis), or in the protected set are skipped.
/// </summary>
public static class BackupRetentionPlanner
{
    public static IReadOnlyList<BackupRetentionDecision> Plan(
        BackupSettings settings,
        IReadOnlyCollection<BackupRecord> records,
        DateTime nowUtc,
        IReadOnlySet<Guid>? protectedIds = null)
    {
        protectedIds ??= new HashSet<Guid>();
        var good = records.Where(r => IsFullyGood(settings, r)).ToList();
        var newestGood = good.OrderByDescending(r => r.CreatedAtUtc).FirstOrDefault();
        if (newestGood is null) return [];

        var newestScheduled = records.Where(r => r.Type == BackupType.Scheduled && r.OverallStatus != BackupOverallStatus.Running)
            .OrderByDescending(r => r.CreatedAtUtc).FirstOrDefault();
        if (newestScheduled is not null && !IsFullyGood(settings, newestScheduled)) return [];

        var decisions = new List<BackupRetentionDecision>();

        void Apply(IEnumerable<BackupRecord> group, int keep, int? days, string label)
        {
            var ordered = group.Where(r => r.OverallStatus is BackupOverallStatus.Succeeded or BackupOverallStatus.PartiallySucceeded)
                .Where(HasAnyCopy)
                .OrderByDescending(r => r.CreatedAtUtc).ToList();
            for (var i = 0; i < ordered.Count; i++)
            {
                var r = ordered[i];
                if (r.Id == newestGood.Id || protectedIds.Contains(r.Id)) continue;
                var overCount = i >= Math.Max(keep, 1);
                var tooOld = days is > 0 && r.CreatedAtUtc < nowUtc.AddDays(-days.Value);
                if (overCount || tooOld)
                    decisions.Add(new BackupRetentionDecision(r.Id, overCount ? $"{label}: beyond newest {Math.Max(keep, 1)}" : $"{label}: older than {days} days"));
            }
        }

        var scheduled = records.Where(r => r.Type == BackupType.Scheduled).ToList();
        Apply(scheduled.Where(r => r.Frequency == BackupFrequency.EverySixHours), settings.SixHourlyRetentionCount, settings.SixHourlyRetentionDays, "6-hourly policy");
        Apply(scheduled.Where(r => r.Frequency != BackupFrequency.EverySixHours), settings.RetentionCount, null, "count policy");
        return decisions;
    }

    private static bool HasAnyCopy(BackupRecord r) =>
        r.LocalStatus == BackupDestinationStatus.Succeeded || r.GoogleDriveStatus == BackupDestinationStatus.Succeeded;

    /// <summary>Succeeded and present on every destination that is currently enabled.</summary>
    public static bool IsFullyGood(BackupSettings s, BackupRecord r) =>
        r.OverallStatus == BackupOverallStatus.Succeeded
        && r.VerificationStatus is BackupVerificationStatus.Verified or BackupVerificationStatus.TestRestored
        && (!s.LocalEnabled || r.LocalStatus == BackupDestinationStatus.Succeeded)
        && (!s.GoogleDriveEnabled || r.GoogleDriveStatus == BackupDestinationStatus.Succeeded);
}
