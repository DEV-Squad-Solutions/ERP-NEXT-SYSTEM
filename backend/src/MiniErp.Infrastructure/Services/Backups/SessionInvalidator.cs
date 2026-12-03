using Microsoft.EntityFrameworkCore;
using MiniErp.Infrastructure.Identity;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>After a restore the database holds the sessions of its moment in time. This kills all of them.</summary>
public static class SessionInvalidator
{
    /// <summary>Revokes every open refresh token and rotates every user's security stamp (access tokens are checked against the stamp on each request). Passwords are not changed.</summary>
    public static async Task InvalidateAllAsync(ApplicationDbContext db, CancellationToken ct)
    {
        var stamp = Guid.NewGuid().ToString("N");
        var now = DateTimeOffset.UtcNow;
        await db.Set<RefreshToken>().Where(t => t.RevokedAtUtc == null)
            .ExecuteUpdateAsync(u => u.SetProperty(t => t.RevokedAtUtc, now), ct);
        await db.Set<ApplicationUser>()
            .ExecuteUpdateAsync(u => u.SetProperty(x => x.SecurityStamp, stamp), ct);
    }
}
