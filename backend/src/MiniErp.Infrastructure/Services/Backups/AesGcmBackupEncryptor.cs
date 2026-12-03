using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using MiniErp.Application.Features.Backups;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>
/// AES-256-GCM, chunked so multi-GB files never sit in memory.
/// File: "MEBK" | version(1) | chunkSize(int32) | nonceBase(4) | headerLen(int32) | headerJson | chunks.
/// Chunk: len(int32) | ciphertext | tag(16). Nonce = nonceBase(4) + chunkIndex(8). AAD = SHA256(prefix) + final-flag,
/// so reordering, truncation, header edits and wrong keys all fail authentication.
/// </summary>
public sealed class AesGcmBackupEncryptor : IBackupEncryptor
{
    private const int ChunkSize = 1024 * 1024;
    private static readonly byte[] Magic = "MEBK"u8.ToArray();
    private readonly Dictionary<string, byte[]> _keys = new();
    private readonly string? _activeKeyId;

    private readonly IBackupKeyStore? _store;

    public AesGcmBackupEncryptor(IOptions<BackupOptions> options, IBackupKeyStore? store = null)
    {
        _store = store;
        var o = options.Value;
        string? raw = o.EncryptionKeyBase64;
        if (string.IsNullOrWhiteSpace(raw) && !string.IsNullOrWhiteSpace(o.EncryptionKeyFile) && File.Exists(o.EncryptionKeyFile))
            raw = File.ReadAllText(o.EncryptionKeyFile).Trim();
        if (!string.IsNullOrWhiteSpace(raw))
        {
            var key = Parse(raw!);
            _activeKeyId = KeyIdOf(key);
            _keys[_activeKeyId] = key;
        }
        foreach (var (_, value) in o.RetiredKeys)
        {
            var key = Parse(value);
            _keys[KeyIdOf(key)] = key;
        }
    }

    /// <summary>A configured key (environment or file) wins. Otherwise the app-generated key is used and created on first need.</summary>
    public string ActiveKeyId => _activeKeyId
        ?? _store?.GetOrCreateActive().KeyId
        ?? throw new InvalidOperationException(
            "No backup encryption key is configured (Backup:EncryptionKeyBase64 or Backup:EncryptionKeyFile).");

    private byte[]? FindKey(string keyId)
    {
        if (_keys.TryGetValue(keyId, out var k)) return k;
        return _store?.LoadAll().TryGetValue(keyId, out var s) == true ? s : null;
    }

    public static string KeyIdOf(byte[] key) => "k-" + Convert.ToHexString(SHA256.HashData(key))[..8].ToLowerInvariant();

    private static byte[] Parse(string base64)
    {
        var key = Convert.FromBase64String(base64.Trim());
        if (key.Length != 32) throw new InvalidOperationException("The backup encryption key must be 32 bytes (base64).");
        return key;
    }

    public async Task EncryptAsync(string plainPath, string encryptedPath, BackupEncryptionHeader header, CancellationToken ct)
    {
        var keyId = ActiveKeyId;
        var key = FindKey(keyId) ?? throw new InvalidOperationException("The active backup key is not available.");
        var headerBytes = JsonSerializer.SerializeToUtf8Bytes(header with { KeyId = keyId });
        var nonceBase = RandomNumberGenerator.GetBytes(4);

        var prefix = new byte[Magic.Length + 1 + 4 + 4 + 4 + headerBytes.Length];
        Magic.CopyTo(prefix, 0);
        prefix[4] = 1;
        BinaryPrimitives.WriteInt32LittleEndian(prefix.AsSpan(5), ChunkSize);
        nonceBase.CopyTo(prefix, 9);
        BinaryPrimitives.WriteInt32LittleEndian(prefix.AsSpan(13), headerBytes.Length);
        headerBytes.CopyTo(prefix, 17);
        var aadBase = SHA256.HashData(prefix);

        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(encryptedPath))!);
        await using var input = new FileStream(plainPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        await using var output = new FileStream(encryptedPath, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true);
        await output.WriteAsync(prefix, ct);

        using var gcm = new AesGcm(key, 16);
        var buffer = new byte[ChunkSize];
        var next = new byte[ChunkSize];
        var read = await FillAsync(input, buffer, ct);
        ulong index = 0;
        while (true)
        {
            var nextRead = read == ChunkSize ? await FillAsync(input, next, ct) : 0;
            var isFinal = nextRead == 0;
            var cipher = new byte[read];
            var tag = new byte[16];
            gcm.Encrypt(Nonce(nonceBase, index), buffer.AsSpan(0, read), cipher, tag, Aad(aadBase, isFinal));
            var len = new byte[4];
            BinaryPrimitives.WriteInt32LittleEndian(len, read);
            await output.WriteAsync(len, ct);
            await output.WriteAsync(cipher, ct);
            await output.WriteAsync(tag, ct);
            if (isFinal) break;
            (buffer, next) = (next, buffer);
            read = nextRead;
            index++;
        }
        await output.FlushAsync(ct);
    }

    public async Task<BackupEncryptionHeader> ReadHeaderAsync(string encryptedPath, CancellationToken ct)
    {
        await using var input = new FileStream(encryptedPath, FileMode.Open, FileAccess.Read, FileShare.Read, 4096, true);
        var (header, _, _, _) = await ReadPrefixAsync(input, ct);
        return header;
    }

    public Task<BackupEncryptionHeader> DecryptAsync(string encryptedPath, string plainPath, CancellationToken ct) =>
        DecryptCoreAsync(encryptedPath, plainPath, null, ct);

    public Task<BackupEncryptionHeader> DecryptWithKeyAsync(string encryptedPath, string plainPath, byte[] key, CancellationToken ct)
    {
        if (key.Length != 32) throw new CryptographicException("The key must be 32 bytes (base64).");
        return DecryptCoreAsync(encryptedPath, plainPath, key, ct);
    }

    private async Task<BackupEncryptionHeader> DecryptCoreAsync(string encryptedPath, string plainPath, byte[]? suppliedKey, CancellationToken ct)
    {
        await using var input = new FileStream(encryptedPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        var (header, nonceBase, aadBase, _) = await ReadPrefixAsync(input, ct);
        var key = suppliedKey ?? FindKey(header.KeyId);
        if (key is null)
            throw new CryptographicException($"The encryption key {header.KeyId} is not available on this server.");
        if (suppliedKey is not null && KeyIdOf(suppliedKey) != header.KeyId)
            throw new CryptographicException($"This is not the key of the file (the file needs key {header.KeyId}).");

        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(plainPath))!);
        try
        {
            await using var output = new FileStream(plainPath, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true);
            using var gcm = new AesGcm(key, 16);
            ulong index = 0;
            var len = new byte[4];
            while (true)
            {
                if (await FillAsync(input, len, ct) != 4) throw new CryptographicException("The backup file is truncated.");
                var n = BinaryPrimitives.ReadInt32LittleEndian(len);
                if (n < 0 || n > ChunkSize) throw new CryptographicException("The backup file is corrupted.");
                var cipher = new byte[n];
                var tag = new byte[16];
                if (await FillAsync(input, cipher, ct) != n || await FillAsync(input, tag, ct) != 16)
                    throw new CryptographicException("The backup file is truncated.");
                var isFinal = input.Position == input.Length;
                var plain = new byte[n];
                gcm.Decrypt(Nonce(nonceBase, index), cipher, tag, plain, Aad(aadBase, isFinal));
                await output.WriteAsync(plain, ct);
                if (isFinal) break;
                index++;
            }
            await output.FlushAsync(ct);
        }
        catch
        {
            try { File.Delete(plainPath); } catch { /* best effort */ }
            throw;
        }
        return header;
    }

    private static async Task<(BackupEncryptionHeader Header, byte[] NonceBase, byte[] AadBase, long DataStart)> ReadPrefixAsync(Stream input, CancellationToken ct)
    {
        var fixedPart = new byte[17];
        if (await FillAsync(input, fixedPart, ct) != 17 || !fixedPart.AsSpan(0, 4).SequenceEqual(Magic) || fixedPart[4] != 1)
            throw new CryptographicException("This is not a MiniERP backup file.");
        var nonceBase = fixedPart.AsSpan(9, 4).ToArray();
        var headerLen = BinaryPrimitives.ReadInt32LittleEndian(fixedPart.AsSpan(13));
        if (headerLen is <= 0 or > 64 * 1024) throw new CryptographicException("The backup header is invalid.");
        var headerBytes = new byte[headerLen];
        if (await FillAsync(input, headerBytes, ct) != headerLen) throw new CryptographicException("The backup file is truncated.");
        var prefix = fixedPart.Concat(headerBytes).ToArray();
        var header = JsonSerializer.Deserialize<BackupEncryptionHeader>(headerBytes) ?? throw new CryptographicException("The backup header is invalid.");
        return (header, nonceBase, SHA256.HashData(prefix), input.Position);
    }

    private static byte[] Nonce(byte[] nonceBase, ulong index)
    {
        var n = new byte[12];
        nonceBase.CopyTo(n, 0);
        BinaryPrimitives.WriteUInt64LittleEndian(n.AsSpan(4), index);
        return n;
    }

    private static byte[] Aad(byte[] aadBase, bool isFinal) => aadBase.Concat(new[] { (byte)(isFinal ? 1 : 0) }).ToArray();

    private static async Task<int> FillAsync(Stream s, byte[] buffer, CancellationToken ct)
    {
        var total = 0;
        while (total < buffer.Length)
        {
            var n = await s.ReadAsync(buffer.AsMemory(total), ct);
            if (n == 0) break;
            total += n;
        }
        return total;
    }
}
