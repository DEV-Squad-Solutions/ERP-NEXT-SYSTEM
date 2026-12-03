using Microsoft.EntityFrameworkCore;
using MiniErp.Infrastructure.Identity;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Credential columns of one user at the moment before a restore. Never logged, never serialized.</summary>
public sealed record CredentialRow(Guid Id, string? UserName, string? PasswordHash, string? SecurityStamp,
    DateTimeOffset? LockoutEnd, bool LockoutEnabled, int AccessFailedCount, bool TwoFactorEnabled);

public sealed record CredentialMergeReport(int Kept, IReadOnlyList<string> LockedBackupOnly, IReadOnlyList<string> LostLiveOnly)
{
    public string Summary() =>
        $"Logins kept from the live system for {Kept} user(s). Locked until an admin resets them (only in the backup): {LockedBackupOnly.Count}" +
        (LockedBackupOnly.Count > 0 ? " [" + string.Join(", ", LockedBackupOnly) + "]" : "") +
        $". Removed by the restore (created after the backup): {LostLiveOnly.Count}" +
        (LostLiveOnly.Count > 0 ? " [" + string.Join(", ", LostLiveOnly) + "]" : "") + ".";
}

/// <summary>Keeps this environment's CURRENT passwords, stamps and lockout across a restore, so old or exposed passwords never come back.</summary>
public static class CredentialPreserver
{
    public static async Task<List<CredentialRow>> CaptureAsync(ApplicationDbContext db, CancellationToken ct) =>
        await db.Set<ApplicationUser>().AsNoTracking()
            .Select(u => new CredentialRow(u.Id, u.UserName, u.PasswordHash, u.SecurityStamp, u.LockoutEnd, u.LockoutEnabled, u.AccessFailedCount, u.TwoFactorEnabled))
            .ToListAsync(ct);

    /// <summary>Call right after the restore. Users in both: current credentials win. Users only in the backup: locked out. Users only in live: reported.</summary>
    public static async Task<CredentialMergeReport> ReapplyAsync(ApplicationDbContext db, IReadOnlyList<CredentialRow> before, CancellationToken ct)
    {
        var restored = await db.Set<ApplicationUser>().AsNoTracking().Select(u => new { u.Id, u.UserName }).ToListAsync(ct);
        var beforeIds = before.Select(b => b.Id).ToHashSet();
        var restoredIds = restored.Select(r => r.Id).ToHashSet();
        var kept = 0;
        foreach (var b in before.Where(b => restoredIds.Contains(b.Id)))
        {
            var c = b;
            await db.Set<ApplicationUser>().Where(u => u.Id == c.Id).ExecuteUpdateAsync(s => s
                .SetProperty(u => u.PasswordHash, c.PasswordHash)
                .SetProperty(u => u.SecurityStamp, c.SecurityStamp)
                .SetProperty(u => u.LockoutEnd, c.LockoutEnd)
                .SetProperty(u => u.LockoutEnabled, c.LockoutEnabled)
                .SetProperty(u => u.AccessFailedCount, c.AccessFailedCount)
                .SetProperty(u => u.TwoFactorEnabled, c.TwoFactorEnabled), ct);
            kept++;
        }
        var backupOnly = restored.Where(r => !beforeIds.Contains(r.Id)).ToList();
        foreach (var r in backupOnly)
        {
            var id = r.Id;
            await db.Set<ApplicationUser>().Where(u => u.Id == id).ExecuteUpdateAsync(s => s
                .SetProperty(u => u.LockoutEnabled, true)
                .SetProperty(u => u.LockoutEnd, DateTimeOffset.MaxValue), ct);
        }
        var lost = before.Where(b => !restoredIds.Contains(b.Id)).Select(b => b.UserName ?? b.Id.ToString()).ToList();
        return new CredentialMergeReport(kept, backupOnly.Select(r => r.UserName ?? r.Id.ToString()).ToList(), lost);
    }
}
