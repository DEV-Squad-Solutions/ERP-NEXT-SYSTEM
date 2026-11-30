using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class AutoKeyTests
{
    private static (DbBackupKeyStore Store, BackupHarness H) Make()
    {
        var h = new BackupHarness();
        var sp = new ServiceCollection().AddSingleton(_ => h.NewContext()).BuildServiceProvider();
        return (new DbBackupKeyStore(sp.GetRequiredService<IServiceScopeFactory>(), new EphemeralDataProtectionProvider()), h);
    }

    private static async Task<BackupEncryptionHeader> RoundTripAsync(AesGcmBackupEncryptor enc, string dir, string text, string? existingEnc = null)
    {
        var plain = Path.Combine(dir, "p.bin"); var cipher = existingEnc ?? Path.Combine(dir, Guid.NewGuid() + ".enc"); var back = Path.Combine(dir, "b.bin");
        if (existingEnc is null)
        {
            await File.WriteAllTextAsync(plain, text);
            await enc.EncryptAsync(plain, cipher, new BackupEncryptionHeader("db", Guid.NewGuid(), Guid.NewGuid(), null, DateTime.UtcNow, ""), CancellationToken.None);
        }
        var header = await enc.DecryptAsync(cipher, back, CancellationToken.None);
        Assert.Equal(text, await File.ReadAllTextAsync(back));
        File.WriteAllText(Path.Combine(dir, "last.txt"), cipher);
        return header;
    }

    [Fact]
    public async Task NoConfigKey_AppCreatesOneKey_ProtectedInDb_AndBackupRoundTrips()
    {
        var (store, h) = Make();
        var enc = new AesGcmBackupEncryptor(Options.Create(new BackupOptions()), store);
        var header = await RoundTripAsync(enc, h.Dir, "hello");
        Assert.Equal(enc.ActiveKeyId, header.KeyId);
        Assert.Equal(enc.ActiveKeyId, store.GetOrCreateActive().KeyId); // same key, not a new one each time
        using var db = h.NewContext();
        var row = await db.BackupEncryptionKeys.SingleAsync();
        Assert.True(row.IsActive);
        Assert.DoesNotContain(Convert.ToBase64String(store.LoadAll()[row.KeyId]), row.ProtectedKey); // not stored in the clear
    }

    [Fact]
    public async Task Rotate_KeepsOldKey_SoOldBackupsStillOpen_AndNewBackupsUseNewKey()
    {
        var (store, h) = Make();
        var enc = new AesGcmBackupEncryptor(Options.Create(new BackupOptions()), store);
        await RoundTripAsync(enc, h.Dir, "old data");
        var oldCipher = File.ReadAllText(Path.Combine(h.Dir, "last.txt"));
        var oldId = enc.ActiveKeyId;

        var (newId, _) = store.Rotate("admin");
        Assert.NotEqual(oldId, newId);
        Assert.Equal(newId, enc.ActiveKeyId);

        var reopened = await RoundTripAsync(enc, h.Dir, "old data", oldCipher);
        Assert.Equal(oldId, reopened.KeyId);
        var fresh = await RoundTripAsync(enc, h.Dir, "new data");
        Assert.Equal(newId, fresh.KeyId);
        using var db = h.NewContext();
        Assert.Equal(2, await db.BackupEncryptionKeys.CountAsync());
        Assert.Single(await db.BackupEncryptionKeys.Where(k => k.IsActive).ToListAsync());
    }

    [Fact]
    public async Task ConfigKeyWins_AndStoreIsNotTouched()
    {
        var (store, h) = Make();
        var o = new BackupOptions { EncryptionKeyBase64 = Convert.ToBase64String(new byte[32].Select((_, i) => (byte)(i + 1)).ToArray()) };
        var enc = new AesGcmBackupEncryptor(Options.Create(o), store);
        var header = await RoundTripAsync(enc, h.Dir, "x");
        Assert.Equal(enc.ActiveKeyId, header.KeyId);
        using var db = h.NewContext();
        Assert.Empty(await db.BackupEncryptionKeys.ToListAsync());
    }

    [Fact]
    public async Task NewStoreInstance_ReadsTheSameKeyFromDb_SoRestartKeepsBackupsReadable()
    {
        var h = new BackupHarness();
        var dp = new EphemeralDataProtectionProvider();
        var sp = new ServiceCollection().AddSingleton(_ => h.NewContext()).BuildServiceProvider();
        var scopes = sp.GetRequiredService<IServiceScopeFactory>();
        var first = new AesGcmBackupEncryptor(Options.Create(new BackupOptions()), new DbBackupKeyStore(scopes, dp));
        await RoundTripAsync(first, h.Dir, "keep me");
        var cipher = File.ReadAllText(Path.Combine(h.Dir, "last.txt"));
        var restarted = new AesGcmBackupEncryptor(Options.Create(new BackupOptions()), new DbBackupKeyStore(scopes, dp));
        await RoundTripAsync(restarted, h.Dir, "keep me", cipher);
        await Task.CompletedTask;
    }
}
