using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Identity;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Admin-only management of the app-generated backup encryption key. Reveal and rotate need the admin's current password.</summary>
public sealed class BackupKeyService(
    ApplicationDbContext db, IBackupKeyStore store, UserManager<ApplicationUser> users,
    ICurrentUserService currentUser, IOptions<BackupOptions> options) : IBackupKeyService
{
    private bool HasConfigKey =>
        !string.IsNullOrWhiteSpace(options.Value.EncryptionKeyBase64)
        || (!string.IsNullOrWhiteSpace(options.Value.EncryptionKeyFile) && File.Exists(options.Value.EncryptionKeyFile));

    private bool IsAdmin => currentUser.GetRoles().Contains("Admin", StringComparer.OrdinalIgnoreCase);

    private static Error AdminOnly() => Error.Forbidden("Backups.KeyForbidden", "إدارة مفتاح التشفير متاحة للمدير فقط.");
    private static Error BadPassword() => Error.Forbidden("Backups.KeyBadPassword", "كلمة السر غير صحيحة.");
    private static Error ConfigWins() => Error.Conflict("Backups.KeyFromConfig", "مفتاح التشفير محدد من إعدادات الخادم، وهو الأولوية. غيّره من هناك.");

    private string UserName()
    {
        var id = currentUser.GetUserId();
        return id.IsSuccess ? id.Value.ToString() : "system";
    }

    private async Task AuditAsync(string action, string? details, CancellationToken ct)
    {
        db.BackupAuditEntries.Add(new BackupAuditEntry { OccurredOnUtc = DateTime.UtcNow, UserName = UserName(), Action = action, BackupId = null, Details = details });
        await db.SaveChangesAsync(ct);
    }

    private async Task<bool> PasswordOkAsync(BackupKeyPasswordRequest r, CancellationToken ct)
    {
        var id = currentUser.GetUserId();
        if (id.IsFailure || string.IsNullOrEmpty(r.Password)) return false;
        var user = await users.FindByIdAsync(id.Value.ToString());
        if (user is null) return false;
        if (await users.IsLockedOutAsync(user)) return false;
        if (await users.CheckPasswordAsync(user, r.Password)) return true;
        await users.AccessFailedAsync(user);
        return false;
    }

    public async Task<Result<BackupKeyStatus>> GetStatusAsync(CancellationToken ct)
    {
        if (!IsAdmin) return Result<BackupKeyStatus>.Failure(AdminOnly());
        var rows = await db.BackupEncryptionKeys.AsNoTracking().OrderByDescending(k => k.CreatedAtUtc).ToListAsync(ct);
        var keys = rows.Select(k => new BackupKeyInfo(k.KeyId, k.IsActive, k.CreatedAtUtc, k.RetiredAtUtc)).ToList();
        var source = HasConfigKey ? "config" : rows.Count > 0 ? "app" : "none";
        return Result<BackupKeyStatus>.Success(new BackupKeyStatus(source, rows.FirstOrDefault(k => k.IsActive)?.KeyId, keys));
    }

    public async Task<Result<BackupKeyStatus>> EnsureAsync(CancellationToken ct)
    {
        if (!IsAdmin) return Result<BackupKeyStatus>.Failure(AdminOnly());
        if (HasConfigKey) return Result<BackupKeyStatus>.Failure(ConfigWins());
        var created = !await db.BackupEncryptionKeys.AnyAsync(k => k.IsActive, ct);
        var (keyId, _) = store.GetOrCreateActive(UserName());
        if (created) await AuditAsync("KeyCreated", $"keyId={keyId}", ct);
        return await GetStatusAsync(ct);
    }

    public async Task<Result<BackupKeyStatus>> RotateAsync(BackupKeyPasswordRequest request, CancellationToken ct)
    {
        if (!IsAdmin) return Result<BackupKeyStatus>.Failure(AdminOnly());
        if (HasConfigKey) return Result<BackupKeyStatus>.Failure(ConfigWins());
        if (!await PasswordOkAsync(request, ct)) { await AuditAsync("KeyRotateRejected", "wrong password", ct); return Result<BackupKeyStatus>.Failure(BadPassword()); }
        var (keyId, _) = store.Rotate(UserName());
        await AuditAsync("KeyRotated", $"newKeyId={keyId}; old keys kept", ct);
        return await GetStatusAsync(ct);
    }

    public async Task<Result<BackupKeyReveal>> RevealAsync(BackupKeyPasswordRequest request, CancellationToken ct)
    {
        if (!IsAdmin) return Result<BackupKeyReveal>.Failure(AdminOnly());
        if (HasConfigKey) return Result<BackupKeyReveal>.Failure(ConfigWins());
        if (!await PasswordOkAsync(request, ct)) { await AuditAsync("KeyRevealRejected", "wrong password", ct); return Result<BackupKeyReveal>.Failure(BadPassword()); }
        var (keyId, key) = store.GetOrCreateActive(UserName());
        await AuditAsync("KeyRevealed", $"keyId={keyId}", ct);
        return Result<BackupKeyReveal>.Success(new BackupKeyReveal(keyId, Convert.ToBase64String(key), $"backup-key-{keyId}.txt"));
    }
}
