using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Stores app-generated backup keys in the database, protected with ASP.NET Data Protection.</summary>
public sealed class DbBackupKeyStore(IServiceScopeFactory scopes, IDataProtectionProvider dp) : IBackupKeyStore
{
    public const string Purpose = "MiniErp.Backups.EncryptionKey.v1";
    private readonly object _gate = new();
    private Dictionary<string, byte[]>? _cache;
    private string? _active;

    public void Invalidate() { lock (_gate) { _cache = null; _active = null; } }

    private void Load(ApplicationDbContext db)
    {
        var p = dp.CreateProtector(Purpose);
        var rows = db.BackupEncryptionKeys.AsNoTracking().ToList();
        _cache = rows.ToDictionary(r => r.KeyId, r => Convert.FromBase64String(p.Unprotect(r.ProtectedKey)));
        _active = rows.FirstOrDefault(r => r.IsActive)?.KeyId;
    }

    public IReadOnlyDictionary<string, byte[]> LoadAll()
    {
        lock (_gate)
        {
            if (_cache is null)
            {
                using var scope = scopes.CreateScope();
                Load(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
            }
            return _cache!;
        }
    }

    public (string KeyId, byte[] Key) GetOrCreateActive(string? createdBy = null)
    {
        lock (_gate)
        {
            if (_cache is null)
            {
                using var scope = scopes.CreateScope();
                Load(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
            }
            if (_active is not null) return (_active, _cache![_active]);
            return CreateLocked(createdBy);
        }
    }

    public (string KeyId, byte[] Key) Rotate(string? createdBy)
    {
        lock (_gate) return CreateLocked(createdBy);
    }

    private (string KeyId, byte[] Key) CreateLocked(string? createdBy)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var key = RandomNumberGenerator.GetBytes(32);
        var keyId = AesGcmBackupEncryptor.KeyIdOf(key);
        var now = DateTime.UtcNow;
        foreach (var old in db.BackupEncryptionKeys.Where(k => k.IsActive).ToList()) { old.IsActive = false; old.RetiredAtUtc = now; }
        db.BackupEncryptionKeys.Add(new BackupEncryptionKey
        {
            KeyId = keyId,
            ProtectedKey = dp.CreateProtector(Purpose).Protect(Convert.ToBase64String(key)),
            IsActive = true,
            CreatedAtUtc = now,
            CreatedBy = createdBy,
        });
        db.SaveChanges();
        Load(db);
        return (keyId, key);
    }
}
