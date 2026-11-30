using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Infrastructure.Services.Backups;

/// <summary>Checks a folder destination (local, UNC/NAS, external drive): exists, writable, free space. Writes and deletes a tiny probe file.</summary>
public static class FileStorageChecker
{
    public const long LowSpaceBytes = 1L * 1024 * 1024 * 1024;

    public static string? ValidatePath(string path)
    {
        if (string.IsNullOrWhiteSpace(path)) return "المسار مطلوب.";
        if (path.Contains('\0') || path.Split('/', '\\').Contains("..")) return "المسار غير مسموح (..).";
        var unc = path.StartsWith(@"\\", StringComparison.Ordinal);
        var win = path.Length >= 3 && char.IsLetter(path[0]) && path[1] == ':' && (path[2] == '\\' || path[2] == '/');
        var unix = path.StartsWith('/');
        return unc || win || unix ? null : "لازم المسار يكون كامل (مثال D:\\Backups أو \\\\NAS\\Share أو /mnt/backups).";
    }

    public static StorageCheckResult Check(string path, bool createIfMissing = false)
    {
        var bad = ValidatePath(path);
        if (bad is not null) return new(StorageConnectionStatus.Unavailable, bad, null, null);
        try
        {
            if (!Directory.Exists(path))
            {
                if (!createIfMissing) return new(StorageConnectionStatus.Unavailable, "المجلد غير موجود أو غير متاح.", null, null);
                Directory.CreateDirectory(path);
            }
        }
        catch (Exception ex) { return new(StorageConnectionStatus.Unavailable, "تعذر الوصول للمسار: " + ex.GetType().Name, null, null); }

        var probe = System.IO.Path.Combine(path, ".probe-" + Guid.NewGuid().ToString("N"));
        try { File.WriteAllText(probe, "ok"); File.Delete(probe); }
        catch (Exception ex) { return new(StorageConnectionStatus.ReadOnly, "لا توجد صلاحية كتابة: " + ex.GetType().Name, null, null); }

        long? free = null, total = null;
        try { var d = new DriveInfo(System.IO.Path.GetPathRoot(path) ?? path); free = d.AvailableFreeSpace; total = d.TotalSize; }
        catch { /* UNC paths and some mounts do not report space */ }

        if (free is < LowSpaceBytes) return new(StorageConnectionStatus.LowSpace, "المساحة المتاحة قليلة.", free, total);
        return new(StorageConnectionStatus.Connected, "متصل وقابل للكتابة.", free, total);
    }
}
