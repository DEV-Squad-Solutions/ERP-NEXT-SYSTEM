using Microsoft.AspNetCore.Identity;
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

public sealed record AccessSnapshot(List<Guid> UserIds, List<(Guid UserId, string Role)> Roles, List<UserCompany> Companies, List<UserCashboxPermission> Cashboxes);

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

    /// <summary>Roles, company access and cashbox permissions of every user right now. A backup must never bring back access that was removed after it.</summary>
    public static async Task<AccessSnapshot> CaptureAccessAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var roles = await (from ur in db.Set<IdentityUserRole<Guid>>().AsNoTracking()
                           join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                           select new { ur.UserId, Role = r.NormalizedName ?? r.Name! }).ToListAsync(ct);
        var companies = await db.UserCompanies.AsNoTracking().ToListAsync(ct);
        var cash = await db.UserCashboxPermissions.AsNoTracking().ToListAsync(ct);
        var users = await db.Set<ApplicationUser>().AsNoTracking().Select(u => u.Id).ToListAsync(ct);
        return new AccessSnapshot(users, roles.Select(r => (r.UserId, r.Role)).ToList(), companies, cash);
    }

    /// <summary>For users present both before and after: current roles/company access/cashbox permissions replace the restored ones.
    /// Users only in the backup keep the backup's access but are locked out by the credential step.</summary>
    public static async Task<string> ReapplyAccessAsync(ApplicationDbContext db, AccessSnapshot before, CancellationToken ct)
    {
        var restoredUsers = (await db.Set<ApplicationUser>().AsNoTracking().Select(u => u.Id).ToListAsync(ct)).ToHashSet();
        var userIdsBefore = before.UserIds.Where(restoredUsers.Contains).ToList();
        var roleIds = await db.Roles.AsNoTracking().ToDictionaryAsync(r => r.NormalizedName ?? r.Name!, r => r.Id, ct);
        var companyIds = (await db.Companies.AsNoTracking().Select(c => c.Id).ToListAsync(ct)).ToHashSet();
        var cashIds = (await db.Set<MiniErp.Domain.Entities.CashManagement.Cashbox>().AsNoTracking().Select(c => c.Id).ToListAsync(ct)).ToHashSet();
        int dropped = 0;
        await db.UserCashboxPermissions.Where(p => userIdsBefore.Contains(p.UserId)).ExecuteDeleteAsync(ct);
        await db.UserCompanies.Where(c => userIdsBefore.Contains(c.UserId)).ExecuteDeleteAsync(ct);
        await db.Set<IdentityUserRole<Guid>>().Where(r => userIdsBefore.Contains(r.UserId)).ExecuteDeleteAsync(ct);
        foreach (var r in before.Roles.Where(r => userIdsBefore.Contains(r.UserId)))
        {
            if (roleIds.TryGetValue(r.Role, out var rid)) db.Set<IdentityUserRole<Guid>>().Add(new IdentityUserRole<Guid> { UserId = r.UserId, RoleId = rid });
            else dropped++;
        }
        foreach (var c in before.Companies.Where(c => userIdsBefore.Contains(c.UserId)))
        {
            if (!companyIds.Contains(c.CompanyId)) { dropped++; continue; }
            db.UserCompanies.Add(new UserCompany { UserId = c.UserId, CompanyId = c.CompanyId, AllCashboxes = c.AllCashboxes, CashboxPermissionsRevision = Guid.NewGuid() });
        }
        await db.SaveChangesAsync(ct);
        foreach (var p in before.Cashboxes.Where(p => userIdsBefore.Contains(p.UserId)))
        {
            if (!companyIds.Contains(p.CompanyId) || !cashIds.Contains(p.CashboxId)) { dropped++; continue; }
            db.UserCashboxPermissions.Add(new UserCashboxPermission { UserId = p.UserId, CompanyId = p.CompanyId, CashboxId = p.CashboxId, CanView = p.CanView, CanExecute = p.CanExecute });
        }
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
        return $"Roles and company access kept as they are now for {userIdsBefore.Count} user(s)" + (dropped > 0 ? $"; {dropped} entr(ies) pointing at items that no longer exist were skipped" : "") + ".";
    }
}
