using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Accounting;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Persistence;

namespace MiniErp.Infrastructure.Services.Backups;

public sealed record BackupManifest(Guid Id, string DatabaseName, Guid InstanceId, string? FiscalYear, BackupType Type,
    BackupFrequency Frequency, DateTime CreatedAtUtc, string FileName, string RelativePath, long SizeBytes, string Sha256,
    string? KeyId, string? GoogleDriveFileId);

/// <summary>Orchestrates backups, destinations, verification, retention and restore. No secrets are ever logged or returned.</summary>
public sealed class BackupService(
    ApplicationDbContext db,
    IDatabaseBackupEngine engine,
    IBackupCloudStorage cloud,
    IBackupEncryptor encryptor,
    IBackupMaintenanceState maintenance,
    IOptions<BackupOptions> options,
    ICurrentUserService currentUser,
    TimeProvider clock,
    IHostEnvironment env,
    ILogger<BackupService> logger) : IBackupService
{
    private readonly BackupOptions _o = options.Value;
    private DateTime Now => clock.GetUtcNow().UtcDateTime;

    private string LocalRoot => Path.IsPathRooted(_o.LocalRoot) ? _o.LocalRoot : Path.Combine(env.ContentRootPath, _o.LocalRoot);
    private string ApiStaging => _o.StagingApiPath(env.ContentRootPath);

    private string CurrentUserName()
    {
        var id = currentUser.GetUserId();
        return id.IsSuccess ? id.Value.ToString() : "system";
    }

    // ---------- settings ----------

    private async Task<BackupSettings> LoadSettingsAsync(CancellationToken ct)
    {
        var s = await db.BackupSettings.FirstOrDefaultAsync(x => x.Id == 1, ct);
        if (s is null)
        {
            s = new BackupSettings { EffectiveFromUtc = Now, UpdatedAtUtc = Now, ThreeDayAnchor = DateOnly.FromDateTime(Now) };
            db.BackupSettings.Add(s);
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException) { db.ChangeTracker.Clear(); s = await db.BackupSettings.FirstAsync(x => x.Id == 1, ct); }
        }
        return s;
    }

    private static string Summary(BackupSettings s)
    {
        var six = $"Every 6 hours: newest {s.SixHourlyRetentionCount} kept (about {Math.Round(s.SixHourlyRetentionCount / 4.0, 1).ToString(CultureInfo.InvariantCulture)} days)"
                  + (s.SixHourlyRetentionDays is > 0 ? $", and nothing older than {s.SixHourlyRetentionDays} days" : "") + ".";
        return $"Daily, every 3 days, weekly, monthly: newest {s.RetentionCount} kept. {six} Manual and pre-restore backups are never deleted automatically. The newest good backup is never deleted.";
    }

    /// <summary>Rows created before the mode existed hold 0; that means the native SQL BACKUP mode.</summary>
    private static BackupMode NormalizeMode(BackupMode mode) => Enum.IsDefined(mode) ? mode : BackupMode.NativeSql;

    private BackupSettingsResponse ToResponse(BackupSettings s) => new(
        s.Frequency, NormalizeMode(s.Mode), s.TimeOfDay.ToString(@"hh\:mm"), s.TimeZoneId, s.WeeklyDay, s.MonthlyDay,
        s.ThreeDayAnchor.ToString("yyyy-MM-dd"), s.LocalEnabled, s.GoogleDriveEnabled, s.RetentionCount,
        s.SixHourlyRetentionCount, s.SixHourlyRetentionDays, s.ScheduleEnabled, Summary(s),
        s.ScheduleEnabled && BackupScheduleCalculator.IsValidZone(s.TimeZoneId) ? BackupScheduleCalculator.NextOccurrenceUtc(s, Now) : null);

    public async Task<Result<BackupSettingsResponse>> GetSettingsAsync(CancellationToken ct = default) =>
        Result<BackupSettingsResponse>.Success(ToResponse(await LoadSettingsAsync(ct)));

    public async Task<Result<BackupSettingsResponse>> UpdateSettingsAsync(BackupSettingsRequest r, CancellationToken ct = default)
    {
        r = r with { Mode = NormalizeMode(r.Mode) };
        if (!TimeSpan.TryParseExact(r.TimeOfDay, @"hh\:mm", CultureInfo.InvariantCulture, out var tod))
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("وقت النسخ يجب أن يكون بصيغة HH:mm.", nameof(r.TimeOfDay)));
        if (!BackupScheduleCalculator.IsValidZone(r.TimeZoneId))
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("المنطقة الزمنية غير معروفة.", nameof(r.TimeZoneId)));
        if (!Enum.IsDefined(r.Frequency) || !Enum.IsDefined(r.WeeklyDay) || !Enum.IsDefined(r.Mode))
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("قيمة غير صحيحة."));
        if (r.MonthlyDay is < 1 or > 31)
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("يوم الشهر بين 1 و 31.", nameof(r.MonthlyDay)));
        if (r.RetentionCount is < 1 or > 5000 || r.SixHourlyRetentionCount is < 1 or > 20000)
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("عدد النسخ المحتفظ بها غير صحيح.", nameof(r.RetentionCount)));
        if (r.SixHourlyRetentionDays is < 1 or > 3650)
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("مدة الاحتفاظ بالأيام غير صحيحة.", nameof(r.SixHourlyRetentionDays)));
        if (!r.LocalEnabled && !r.GoogleDriveEnabled) return Result<BackupSettingsResponse>.Failure(BackupErrors.NoDestination());
        var anchor = DateOnly.FromDateTime(Now);
        if (!string.IsNullOrWhiteSpace(r.ThreeDayAnchor) && !DateOnly.TryParseExact(r.ThreeDayAnchor, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out anchor))
            return Result<BackupSettingsResponse>.Failure(BackupErrors.InvalidSettings("تاريخ بداية دورة الثلاثة أيام غير صحيح.", nameof(r.ThreeDayAnchor)));

        var s = await LoadSettingsAsync(ct);
        var scheduleChanged = s.Frequency != r.Frequency || s.TimeOfDay != tod || s.TimeZoneId != r.TimeZoneId || s.WeeklyDay != r.WeeklyDay
            || s.MonthlyDay != r.MonthlyDay || (r.Frequency == BackupFrequency.EveryThreeDays && !string.IsNullOrWhiteSpace(r.ThreeDayAnchor) && s.ThreeDayAnchor != anchor)
            || (r.ScheduleEnabled && !s.ScheduleEnabled);
        s.Frequency = r.Frequency; s.TimeOfDay = tod; s.TimeZoneId = r.TimeZoneId; s.WeeklyDay = r.WeeklyDay; s.MonthlyDay = r.MonthlyDay;
        if (!string.IsNullOrWhiteSpace(r.ThreeDayAnchor)) s.ThreeDayAnchor = anchor;
        s.LocalEnabled = r.LocalEnabled; s.GoogleDriveEnabled = r.GoogleDriveEnabled; s.RetentionCount = r.RetentionCount;
        s.SixHourlyRetentionCount = r.SixHourlyRetentionCount; s.SixHourlyRetentionDays = r.SixHourlyRetentionDays; s.ScheduleEnabled = r.ScheduleEnabled;
        if (s.Mode != r.Mode) { s.Mode = r.Mode; Audit("BackupModeChanged", null, $"mode={r.Mode}"); }
        if (scheduleChanged) s.EffectiveFromUtc = Now;
        s.UpdatedAtUtc = Now; s.UpdatedBy = CurrentUserName();
        Audit("SettingsChanged", null, $"frequency={s.Frequency}, time={r.TimeOfDay}, zone={s.TimeZoneId}, local={s.LocalEnabled}, drive={s.GoogleDriveEnabled}, keep={s.RetentionCount}, keep6h={s.SixHourlyRetentionCount}");
        await db.SaveChangesAsync(ct);
        return Result<BackupSettingsResponse>.Success(ToResponse(s));
    }

    private void Audit(string action, Guid? backupId, string? details, string? user = null) =>
        db.BackupAuditEntries.Add(new BackupAuditEntry { OccurredOnUtc = Now, UserName = user ?? CurrentUserName(), Action = action, BackupId = backupId, Details = Trunc(details, 2000) });

    private static string? Trunc(string? s, int n) => s is null ? null : s.Length <= n ? s : s[..n];

    // ---------- reading ----------

    private bool LocalFileExists(BackupRecord r) => r.LocalStatus == BackupDestinationStatus.Succeeded && r.LocalRelativePath is not null && File.Exists(SafeLocalPath(r.LocalRelativePath));

    private static bool CanRestoreRecord(BackupRecord r) =>
        r.OverallStatus is BackupOverallStatus.Succeeded or BackupOverallStatus.PartiallySucceeded
        && (r.LocalStatus == BackupDestinationStatus.Succeeded || (r.GoogleDriveStatus == BackupDestinationStatus.Succeeded && r.GoogleDriveFileId is not null));

    private static BackupHistoryItem ToItem(BackupRecord r) => new(r.Id, r.DatabaseName, r.FiscalYear, r.Type, NormalizeMode(r.Kind), r.Frequency, r.CreatedAtUtc, r.CompletedAtUtc,
        r.FileName, r.SizeBytes, r.LocalStatus, r.GoogleDriveStatus, r.GoogleDriveFileId, r.Sha256, r.VerificationStatus, r.OverallStatus, r.ErrorDetails, r.CreatedBy, CanRestoreRecord(r),
        r.OverallStatus == BackupOverallStatus.Failed || r.ErrorDetails is not null ? BackupFailureAdvisor.Explain(r.ErrorDetails) : null,
        r.EncryptionKeyId);

    public async Task<Result<PagedResponse<BackupHistoryItem>>> GetHistoryAsync(PaginationRequest p, BackupHistoryFilter f, CancellationToken ct = default)
    {
        IQueryable<BackupRecord> q = db.BackupRecords.AsNoTracking();
        if (f.Type is { } t) q = q.Where(x => x.Type == t);
        if (f.Status is { } st) q = q.Where(x => x.OverallStatus == st);
        if (f.Frequency is { } fr) q = q.Where(x => x.Frequency == fr);
        if (f.FromUtc is { } from) q = q.Where(x => x.CreatedAtUtc >= from);
        if (f.ToUtc is { } to) q = q.Where(x => x.CreatedAtUtc <= to);
        if (!string.IsNullOrWhiteSpace(f.Search))
        {
            var s = f.Search.Trim();
            Guid? idSearch = Guid.TryParse(s, out var g) ? g : null;
            q = q.Where(x => x.FileName.Contains(s) || x.DatabaseName.Contains(s) || x.CreatedBy.Contains(s)
                || (x.FiscalYear != null && x.FiscalYear.Contains(s)) || (x.GoogleDriveFileId != null && x.GoogleDriveFileId.Contains(s))
                || (x.Sha256 != null && x.Sha256.Contains(s)) || (idSearch != null && x.Id == idSearch));
        }
        var desc = f.Descending;
        q = (f.SortBy?.ToLowerInvariant()) switch
        {
            "size" => desc ? q.OrderByDescending(x => x.SizeBytes) : q.OrderBy(x => x.SizeBytes),
            "status" => desc ? q.OrderByDescending(x => x.OverallStatus) : q.OrderBy(x => x.OverallStatus),
            "type" => desc ? q.OrderByDescending(x => x.Type) : q.OrderBy(x => x.Type),
            _ => desc ? q.OrderByDescending(x => x.CreatedAtUtc) : q.OrderBy(x => x.CreatedAtUtc),
        };
        var size = Math.Clamp(p.PageSize, 1, PaginationRequest.MaxPageSize);
        var page = Math.Max(1, p.PageNumber);
        var total = await q.CountAsync(ct);
        var rows = await q.Skip((page - 1) * size).Take(size).ToListAsync(ct);
        return Result<PagedResponse<BackupHistoryItem>>.Success(new PagedResponse<BackupHistoryItem>(rows.Select(ToItem).ToList(), page, size, total, (int)Math.Ceiling(total / (double)size)));
    }

    public async Task<Result<BackupHistoryItem>> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var r = await db.BackupRecords.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return r is null ? Result<BackupHistoryItem>.Failure(BackupErrors.NotFound(id)) : Result<BackupHistoryItem>.Success(ToItem(r));
    }

    public async Task<Result<BackupFileDownload>> GetDownloadAsync(Guid id, CancellationToken ct = default)
    {
        var r = await db.BackupRecords.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null) return Result<BackupFileDownload>.Failure(BackupErrors.NotFound(id));
        if (!LocalFileExists(r))
            return Result<BackupFileDownload>.Failure(BackupErrors.SourceUnavailable(BackupRestoreSource.Local));
        var path = SafeLocalPath(r.LocalRelativePath!);
        return Result<BackupFileDownload>.Success(
            new BackupFileDownload(path, r.FileName, new FileInfo(path).Length));
    }

    public async Task<Result<PagedResponse<BackupAuditEntryResponse>>> GetAuditAsync(PaginationRequest p, Guid? backupId, CancellationToken ct = default)
    {
        var q = db.BackupAuditEntries.AsNoTracking().AsQueryable();
        if (backupId is { } b) q = q.Where(x => x.BackupId == b);
        var size = Math.Clamp(p.PageSize, 1, PaginationRequest.MaxPageSize);
        var page = Math.Max(1, p.PageNumber);
        var total = await q.CountAsync(ct);
        var rows = await q.OrderByDescending(x => x.Id).Skip((page - 1) * size).Take(size).ToListAsync(ct);
        return Result<PagedResponse<BackupAuditEntryResponse>>.Success(new PagedResponse<BackupAuditEntryResponse>(
            rows.Select(x => new BackupAuditEntryResponse(x.Id, x.OccurredOnUtc, x.UserName, x.Action, x.BackupId, x.Details)).ToList(), page, size, total, (int)Math.Ceiling(total / (double)size)));
    }

    public async Task<Result<BackupDashboardResponse>> GetDashboardAsync(CancellationToken ct = default)
    {
        var s = await LoadSettingsAsync(ct);
        var lastOk = await db.BackupRecords.AsNoTracking().Where(x => x.OverallStatus == BackupOverallStatus.Succeeded || x.OverallStatus == BackupOverallStatus.PartiallySucceeded)
            .OrderByDescending(x => x.CreatedAtUtc).Select(x => (DateTime?)x.CreatedAtUtc).FirstOrDefaultAsync(ct);
        var total = await db.BackupRecords.CountAsync(ct);
        var failed = await db.BackupRecords.CountAsync(x => x.OverallStatus == BackupOverallStatus.Failed, ct);
        var local = HealthOfLocal(s.LocalEnabled);
        var drive = !s.GoogleDriveEnabled ? new BackupDestinationHealth(false, false, "Disabled")
            : await DriveHealth(ct);
        return Result<BackupDashboardResponse>.Success(new BackupDashboardResponse(lastOk, ToResponse(s).NextScheduledBackupUtc, total, failed, local, drive,
            await engine.GetCurrentDatabaseNameAsync(ct), await CurrentFiscalYearAsync(ct), s.Frequency, Summary(s), _o.RestoreEnabled, maintenance.IsRestoring, _o.AllowFromFileCredentials));
    }

    private async Task<BackupDestinationHealth> DriveHealth(CancellationToken ct)
    {
        var (ok, msg) = await cloud.CheckHealthAsync(ct);
        return new BackupDestinationHealth(true, ok, msg);
    }

    private BackupDestinationHealth HealthOfLocal(bool enabled)
    {
        if (!enabled) return new BackupDestinationHealth(false, false, "Disabled");
        try
        {
            Directory.CreateDirectory(LocalRoot);
            var probe = Path.Combine(LocalRoot, $".probe-{Guid.NewGuid():N}");
            File.WriteAllText(probe, "ok");
            File.Delete(probe);
            return new BackupDestinationHealth(true, true, "Writable.");
        }
        catch (Exception ex) { return new BackupDestinationHealth(true, false, ex.Message); }
    }

    private async Task<string?> CurrentFiscalYearAsync(CancellationToken ct)
    {
        try
        {
            var names = await db.Set<FiscalYear>().IgnoreQueryFilters().AsNoTracking().Where(x => x.IsCurrent).Select(x => x.Name).Distinct().ToListAsync(ct);
            return names.Count == 0 ? null : Trunc(string.Join(", ", names), 200);
        }
        catch (Exception ex) { logger.LogDebug(ex, "Could not read the current fiscal year."); return null; }
    }

    // ---------- paths ----------

    /// <summary>Builds the absolute local path from a stored relative path and refuses anything outside the local root.</summary>
    public string SafeLocalPath(string relative)
    {
        var root = Path.GetFullPath(LocalRoot);
        var full = Path.GetFullPath(Path.Combine(root, relative));
        if (!full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal)) throw new InvalidOperationException("Invalid backup path.");
        return full;
    }

    private static string SafeName(string s) => new(s.Select(c => char.IsLetterOrDigit(c) || c is '_' or '-' ? c : '_').ToArray());

    // ---------- creating a backup ----------

    public async Task<Result<BackupHistoryItem>> CreateManualBackupAsync(CreateBackupRequest request, CancellationToken ct = default)
    {
        if (!request.Confirm) return Result<BackupHistoryItem>.Failure(BackupErrors.InvalidSettings("أكد النسخ الاحتياطي اليدوي (confirm = true).", nameof(request.Confirm)));
        var s = await LoadSettingsAsync(ct);
        if (!s.LocalEnabled && !s.GoogleDriveEnabled) return Result<BackupHistoryItem>.Failure(BackupErrors.NoDestination());
        using var op = maintenance.TryBeginOperation();
        if (op is null || maintenance.IsRestoring) return Result<BackupHistoryItem>.Failure(BackupErrors.Busy());
        var rec = await RunBackupAsync(s, BackupType.Manual, s.Frequency, null, CurrentUserName(), request.Note, forceLocal: false, ct);
        return Result<BackupHistoryItem>.Success(ToItem(rec));
    }

    private async Task<BackupRecord> RunBackupAsync(BackupSettings s, BackupType type, BackupFrequency freq, DateTime? scheduledFor, string createdBy, string? note, bool forceLocal, CancellationToken ct)
    {
        var useLocal = s.LocalEnabled || forceLocal;
        var useDrive = s.GoogleDriveEnabled && type != BackupType.PreRestore;
        var dbName = await engine.GetCurrentDatabaseNameAsync(ct);
        var id = Guid.NewGuid();
        var created = Now;
        var rec = new BackupRecord
        {
            Id = id, DatabaseName = dbName, InstanceId = s.InstanceId, FiscalYear = await CurrentFiscalYearAsync(ct), Type = type, Kind = s.Mode, Frequency = freq,
            ScheduledForUtc = scheduledFor, CreatedAtUtc = created, FileName = $"{SafeName(dbName)}_{created:yyyyMMddTHHmmssZ}_{id.ToString("N")[..8]}.bak.enc",
            LocalStatus = useLocal ? BackupDestinationStatus.Pending : BackupDestinationStatus.NotRequested,
            GoogleDriveStatus = useDrive ? BackupDestinationStatus.Pending : BackupDestinationStatus.NotRequested,
            OverallStatus = BackupOverallStatus.Running, CreatedBy = createdBy,
        };
        db.BackupRecords.Add(rec);
        Audit("BackupStarted", id, $"{type}, {freq}" + (string.IsNullOrWhiteSpace(note) ? "" : $", note: {Trunc(note, 200)}"), createdBy);
        await db.SaveChangesAsync(ct);

        var plainName = $"{id:N}.bak";
        var plainApi = Path.Combine(ApiStaging, plainName);
        var plainSql = Path.Combine(_o.SqlStagingDirectory, plainName);
        var encTmp = Path.Combine(ApiStaging, $"{id:N}.enc");
        string? error = null;
        try
        {
            Directory.CreateDirectory(ApiStaging);
            await engine.BackupAsync(dbName, plainSql, ct);
            if (engine.FallbackMode is { } usedMode)
            {
                // Native BACKUP was refused by the host: the backup was taken by the app-level engine instead. Say so, and stop retrying native.
                rec.Kind = usedMode;
                rec.ErrorDetails = Trunc("Note: native BACKUP failed, the app-level backup was used instead. Reason: " + engine.FallbackReason, 1900);
                if (s.Mode != usedMode) { s.Mode = usedMode; Audit("BackupModeChanged", id, $"mode={usedMode} (automatic: native BACKUP was refused by the database host)", createdBy); }
            }
            var info = await engine.VerifyAsync(plainApi, ct);
            if (!info.Readable || !string.Equals(info.DatabaseName, dbName, StringComparison.OrdinalIgnoreCase))
            {
                rec.VerificationStatus = BackupVerificationStatus.Failed;
                throw new InvalidDataException("The backup file failed verification: " + (info.Detail ?? "database name mismatch"));
            }
            await encryptor.EncryptAsync(plainApi, encTmp, new BackupEncryptionHeader(dbName, s.InstanceId, id, rec.FiscalYear, created, encryptor.ActiveKeyId), ct);
            rec.EncryptionKeyId = encryptor.ActiveKeyId;
            rec.SizeBytes = new FileInfo(encTmp).Length;
            rec.Sha256 = await Sha256Async(encTmp, ct);
            rec.Md5 = null;
            Audit("BackupCreated", id, $"size={rec.SizeBytes}, sha256={rec.Sha256}", createdBy);
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex)
        {
            error = $"{ex.GetType().Name}: {ex.Message}";
            logger.LogError(ex, "Backup {BackupId} failed while creating the file.", id);
        }
        finally
        {
            TryDelete(plainApi);
        }

        if (error is null && useLocal)
        {
            try
            {
                var rel = Path.Combine(SafeName(dbName), created.Year.ToString(CultureInfo.InvariantCulture), rec.FileName);
                var dest = SafeLocalPath(rel);
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                File.Copy(encTmp, dest, overwrite: false);
                if (await Sha256Async(dest, ct) != rec.Sha256) throw new InvalidDataException("Local copy checksum mismatch.");
                rec.LocalRelativePath = rel;
                rec.LocalStatus = BackupDestinationStatus.Succeeded;
                rec.VerificationStatus = BackupVerificationStatus.Verified;
                WriteManifest(rec, dest);
                Audit("StoredLocal", id, null, createdBy);
            }
            catch (Exception ex)
            {
                rec.LocalStatus = BackupDestinationStatus.Failed;
                rec.ErrorDetails = Trunc($"Local: {ex.GetType().Name}: {ex.Message}", 1900);
                logger.LogError(ex, "Backup {BackupId}: local copy failed.", id);
            }
        }

        if (error is null && useDrive)
        {
            try
            {
                if (!cloud.IsConfigured) throw new InvalidOperationException("Google Drive is not configured on the server.");
                rec.UploadAttempts++;
                var up = await cloud.UploadAsync(encTmp, rec.FileName, $"MiniERP backup {id}", ct);
                rec.GoogleDriveFileId = up.FileId;
                rec.GoogleDriveStatus = BackupDestinationStatus.Succeeded;
                if (rec.VerificationStatus == BackupVerificationStatus.NotVerified) rec.VerificationStatus = BackupVerificationStatus.Verified;
                Audit("UploadedToDrive", id, $"fileId={up.FileId}", createdBy);
            }
            catch (Exception ex)
            {
                rec.GoogleDriveStatus = BackupDestinationStatus.Failed;
                rec.ErrorDetails = Trunc((rec.ErrorDetails is null ? "" : rec.ErrorDetails + " | ") + $"Drive: {ex.GetType().Name}: {ex.Message}", 1900);
                logger.LogError(ex, "Backup {BackupId}: Drive upload failed.", id);
            }
        }
        var extraOk = 0; var extraBad = 0;
        if (error is null)
        {
            var dests = await db.BackupStorageDestinations.Where(x => x.Enabled && x.AutomaticBackupEnabled && x.ProviderType != StorageProviderType.GoogleDrive).OrderBy(x => x.Priority).ToListAsync(ct);
            foreach (var d in dests)
            {
                var copy = new BackupCopy { BackupId = id, StorageDestinationId = d.Id, UploadStatus = BackupDestinationStatus.Pending, SizeBytes = rec.SizeBytes };
                db.BackupCopies.Add(copy);
                try
                {
                    var chk = FileStorageChecker.Check(d.Path, createIfMissing: true);
                    if (chk.Status is StorageConnectionStatus.Unavailable or StorageConnectionStatus.ReadOnly) throw new IOException(chk.Message);
                    if (chk.AvailableBytes is { } free && free < rec.SizeBytes * 2) throw new IOException("Not enough free space.");
                    var rel = Path.Combine(SafeName(dbName), created.Year.ToString(CultureInfo.InvariantCulture), rec.FileName);
                    var target = Path.Combine(d.Path, rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                    var part = target + ".part";
                    File.Copy(encTmp, part, overwrite: true);
                    if (await Sha256Async(part, ct) != rec.Sha256) { TryDelete(part); throw new InvalidDataException("Copy checksum mismatch."); }
                    File.Move(part, target, overwrite: false);   // only a complete, verified file gets its final name
                    copy.Location = rel; copy.UploadStatus = BackupDestinationStatus.Succeeded; copy.UploadedAtUtc = Now; copy.VerificationStatus = BackupVerificationStatus.Verified;
                    d.LastSuccessfulBackupUtc = Now; d.ConnectionStatus = chk.Status; d.LastError = null; d.AvailableSpaceBytes = chk.AvailableBytes; d.TotalSpaceBytes = chk.TotalBytes; d.LastConnectionCheckUtc = Now;
                    extraOk++;
                    Audit("StoredCopy", id, d.DisplayName, createdBy);
                }
                catch (Exception ex)
                {
                    copy.UploadStatus = BackupDestinationStatus.Failed; copy.LastError = Trunc($"{ex.GetType().Name}: {ex.Message}", 900); copy.RetryCount++;
                    d.ConnectionStatus = StorageConnectionStatus.Unavailable; d.LastError = copy.LastError; d.LastConnectionCheckUtc = Now;
                    rec.ErrorDetails = Trunc((rec.ErrorDetails is null ? "" : rec.ErrorDetails + " | ") + $"{d.DisplayName}: {ex.GetType().Name}", 1900);
                    extraBad++;
                    logger.LogError(ex, "Backup {BackupId}: copy to {Dest} failed.", id, d.DisplayName);
                }
            }
        }
        TryDelete(encTmp);

        if (error is not null)
        {
            rec.LocalStatus = rec.LocalStatus == BackupDestinationStatus.Pending ? BackupDestinationStatus.Failed : rec.LocalStatus;
            rec.GoogleDriveStatus = rec.GoogleDriveStatus == BackupDestinationStatus.Pending ? BackupDestinationStatus.Failed : rec.GoogleDriveStatus;
            rec.ErrorDetails = Trunc(error, 1900);
            rec.OverallStatus = BackupOverallStatus.Failed;
        }
        else
        {
            var ok = extraOk + new[] { rec.LocalStatus, rec.GoogleDriveStatus }.Count(x => x == BackupDestinationStatus.Succeeded);
            var bad = extraBad + new[] { rec.LocalStatus, rec.GoogleDriveStatus }.Count(x => x == BackupDestinationStatus.Failed);
            rec.OverallStatus = ok == 0 ? BackupOverallStatus.Failed : bad > 0 ? BackupOverallStatus.PartiallySucceeded : BackupOverallStatus.Succeeded;
        }
        rec.CompletedAtUtc = Now;
        Audit(rec.OverallStatus == BackupOverallStatus.Failed ? "BackupFailed" : "BackupCompleted", id, $"overall={rec.OverallStatus}, local={rec.LocalStatus}, drive={rec.GoogleDriveStatus}", createdBy);
        await db.SaveChangesAsync(ct);
        return rec;
    }

    private void WriteManifest(BackupRecord r, string encPath)
    {
        var m = new BackupManifest(r.Id, r.DatabaseName, r.InstanceId, r.FiscalYear, r.Type, r.Frequency, r.CreatedAtUtc, r.FileName, r.LocalRelativePath ?? "", r.SizeBytes, r.Sha256 ?? "", r.EncryptionKeyId, r.GoogleDriveFileId);
        File.WriteAllText(encPath + ".manifest.json", JsonSerializer.Serialize(m, new JsonSerializerOptions { WriteIndented = true }));
    }

    private static async Task<string> Sha256Async(string path, CancellationToken ct)
    {
        await using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        return Convert.ToHexString(await SHA256.HashDataAsync(fs, ct)).ToLowerInvariant();
    }

    private static void TryDelete(string path) { try { if (File.Exists(path)) File.Delete(path); } catch { /* best effort */ } }

    // ---------- scheduler ----------

    public async Task<bool> RunDueScheduledBackupAsync(CancellationToken ct = default)
    {
        using var op = maintenance.TryBeginOperation();
        if (op is null || maintenance.IsRestoring) return false;

        // We hold the exclusive lock, so any record still "Running" belongs to a process that died.
        var stuck = await db.BackupRecords.Where(x => x.OverallStatus == BackupOverallStatus.Running).ToListAsync(ct);
        foreach (var r in stuck)
        {
            r.OverallStatus = BackupOverallStatus.Failed;
            r.ErrorDetails = "Interrupted (the service stopped before this backup finished).";
            r.CompletedAtUtc = Now;
            if (r.LocalStatus == BackupDestinationStatus.Pending) r.LocalStatus = BackupDestinationStatus.Failed;
            if (r.GoogleDriveStatus == BackupDestinationStatus.Pending) r.GoogleDriveStatus = BackupDestinationStatus.Failed;
            Audit("BackupInterrupted", r.Id, null, "system");
        }
        if (stuck.Count > 0) await db.SaveChangesAsync(ct);

        var s = await LoadSettingsAsync(ct);
        if (!s.ScheduleEnabled || (!s.LocalEnabled && !s.GoogleDriveEnabled) || !BackupScheduleCalculator.IsValidZone(s.TimeZoneId)) return false;
        var due = BackupScheduleCalculator.LatestOccurrenceAtOrBeforeUtc(s, Now);
        if (due is null || due.Value < s.EffectiveFromUtc) return false;
        if (await db.BackupRecords.AnyAsync(x => x.ScheduledForUtc == due.Value, ct)) return false;

        try
        {
            await RunBackupAsync(s, BackupType.Scheduled, s.Frequency, due.Value, "system", null, false, ct);
        }
        catch (DbUpdateException ex)
        {
            logger.LogWarning(ex, "Scheduled occurrence {Due:o} was already claimed by another instance.", due);
            db.ChangeTracker.Clear();
            return false;
        }
        await ApplyRetentionAsync(s, ct);
        return true;
    }

    // ---------- delete ----------

    /// <summary>Admin-only hard delete of one backup: local encrypted file + manifest, Drive copy, extra destination copies, then the history row.</summary>
    public async Task<Result<bool>> DeleteBackupAsync(Guid id, CancellationToken ct = default)
    {
        var r = await db.BackupRecords.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null) return Result<bool>.Failure(BackupErrors.NotFound(id));
        if (r.OverallStatus == BackupOverallStatus.Running) return Result<bool>.Failure(BackupErrors.Busy());

        var removed = new List<string>();
        if (r.LocalRelativePath is not null && r.LocalStatus is BackupDestinationStatus.Succeeded or BackupDestinationStatus.Failed or BackupDestinationStatus.Pending)
        {
            var p = SafeLocalPath(r.LocalRelativePath);
            TryDelete(p); TryDelete(p + ".manifest.json");
            removed.Add("local");
        }
        if (r.GoogleDriveStatus == BackupDestinationStatus.Succeeded && r.GoogleDriveFileId is not null)
        {
            try { await cloud.DeleteAsync(r.GoogleDriveFileId, ct); removed.Add("drive"); }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Delete: Drive copy of backup {BackupId} could not be removed.", id);
                removed.Add("drive-error");
            }
        }
        var copies = await db.BackupCopies.Where(c => c.BackupId == id).ToListAsync(ct);
        if (copies.Count > 0)
        {
            var dests = await db.BackupStorageDestinations.ToListAsync(ct);
            foreach (var c in copies)
            {
                var d = dests.FirstOrDefault(x => x.Id == c.StorageDestinationId);
                if (d is not null && c.Location is not null && d.ProviderType != StorageProviderType.GoogleDrive)
                {
                    var full = Path.GetFullPath(Path.Combine(d.Path, c.Location));
                    if (full.StartsWith(Path.GetFullPath(d.Path), StringComparison.Ordinal)) TryDelete(full);
                }
            }
            db.BackupCopies.RemoveRange(copies);
            removed.Add($"copies:{copies.Count}");
        }
        db.BackupRecords.Remove(r);
        Audit("BackupDeleted", id, $"file={r.FileName}, size={r.SizeBytes}, removed: {string.Join(",", removed)}");
        await db.SaveChangesAsync(ct);
        return Result<bool>.Success(true);
    }

    // ---------- retention ----------

    private async Task ApplyRetentionAsync(BackupSettings s, CancellationToken ct, IReadOnlySet<Guid>? protectedIds = null)
    {
        var all = await db.BackupRecords.Where(x => x.OverallStatus != BackupOverallStatus.Running).ToListAsync(ct);
        var plan = BackupRetentionPlanner.Plan(s, all, Now, protectedIds);
        foreach (var d in plan)
        {
            var r = all.First(x => x.Id == d.BackupId);
            var details = new List<string>();
            try
            {
                if (r.LocalStatus == BackupDestinationStatus.Succeeded && r.LocalRelativePath is not null)
                {
                    var p = SafeLocalPath(r.LocalRelativePath);
                    TryDelete(p); TryDelete(p + ".manifest.json");
                    r.LocalStatus = BackupDestinationStatus.Deleted;
                    details.Add("local");
                }
                if (r.GoogleDriveStatus == BackupDestinationStatus.Succeeded && r.GoogleDriveFileId is not null)
                {
                    await cloud.DeleteAsync(r.GoogleDriveFileId, ct);
                    r.GoogleDriveStatus = BackupDestinationStatus.Deleted;
                    details.Add("drive");
                }
            }
            catch (Exception ex)
            {
                details.Add($"error: {ex.GetType().Name}");
                logger.LogWarning(ex, "Retention could not fully delete backup {BackupId}.", r.Id);
            }
            Audit("RetentionDeleted", r.Id, $"{d.Reason}; removed: {string.Join(",", details)}", "system");
        }
        await ApplyDestinationRetentionAsync(all, protectedIds, ct);
        if (plan.Count > 0) await db.SaveChangesAsync(ct);
    }

    /// <summary>Per-destination retention (count and/or days) for folder destinations. A copy is removed only when it is outside
    /// that destination's policy AND the same backup still has another verified copy elsewhere. Manual, pre-restore, running and
    /// protected backups are never touched, and the newest copy of each destination is always kept.</summary>
    private async Task ApplyDestinationRetentionAsync(List<BackupRecord> all, IReadOnlySet<Guid>? protectedIds, CancellationToken ct)
    {
        var dests = await db.BackupStorageDestinations.Where(d => d.RetentionCount != null || d.RetentionDays != null).ToListAsync(ct);
        if (dests.Count == 0) return;
        var byId = all.ToDictionary(x => x.Id);
        var allCopies = await db.BackupCopies.Where(c => c.UploadStatus == BackupDestinationStatus.Succeeded).ToListAsync(ct);
        var changed = false;
        foreach (var d in dests.Where(x => x.ProviderType != StorageProviderType.GoogleDrive))
        {
            var mine = allCopies.Where(c => c.StorageDestinationId == d.Id && byId.ContainsKey(c.BackupId))
                .OrderByDescending(c => byId[c.BackupId].CreatedAtUtc).ToList();
            for (var i = 1; i < mine.Count; i++)   // index 0 = newest copy here: always kept
            {
                var c = mine[i]; var r = byId[c.BackupId];
                if (r.Type != BackupType.Scheduled || r.OverallStatus == BackupOverallStatus.Running || protectedIds?.Contains(r.Id) == true) continue;
                var overCount = d.RetentionCount is { } n && i >= n;
                var overAge = d.RetentionDays is { } days && r.CreatedAtUtc < Now.AddDays(-days);
                if (!overCount && !overAge) continue;
                var otherCopy = allCopies.Any(o => o.BackupId == c.BackupId && o.StorageDestinationId != d.Id)
                    || (r.LocalStatus == BackupDestinationStatus.Succeeded && LocalFileExists(r))
                    || (r.GoogleDriveStatus == BackupDestinationStatus.Succeeded && r.GoogleDriveFileId is not null);
                if (!otherCopy || c.Location is null) continue;
                var full = Path.GetFullPath(Path.Combine(d.Path, c.Location));
                if (!full.StartsWith(Path.GetFullPath(d.Path), StringComparison.Ordinal)) continue;
                TryDelete(full);
                c.UploadStatus = BackupDestinationStatus.Deleted; changed = true;
                Audit("RetentionDeletedCopy", r.Id, $"{d.DisplayName}: {(overCount ? "count" : "age")} policy", "system");
            }
        }
        if (changed) await db.SaveChangesAsync(ct);
    }

    // ---------- restore ----------

    public static string PhraseFor(string database, Guid id) => $"RESTORE {database} {id}";

    public async Task<Result<RestorePreviewResponse>> PreviewRestoreAsync(Guid id, BackupRestoreSource? source, CancellationToken ct = default)
    {
        var r = await db.BackupRecords.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null) return Result<RestorePreviewResponse>.Failure(BackupErrors.NotFound(id));
        var target = await engine.GetCurrentDatabaseNameAsync(ct);
        var local = LocalFileExists(r);
        var drive = r.GoogleDriveStatus == BackupDestinationStatus.Succeeded && r.GoogleDriveFileId is not null;
        var warnings = new List<string>
        {
            $"All current data in database '{target}' will be replaced with the data as it was at {r.CreatedAtUtc:u}. Everything entered after that time is lost unless you restore the safety backup.",
            "A safety backup of the current data is taken first and kept. Users are blocked while the restore runs.",
            "The check performed before the restore proves the file is readable and unmodified. It does not prove every record is logically correct.",
        };
        if (!string.Equals(r.DatabaseName, target, StringComparison.OrdinalIgnoreCase)) warnings.Add($"This backup was taken from database '{r.DatabaseName}', not '{target}'. The restore will be refused.");
        if (!CanRestoreRecord(r)) warnings.Add("This backup is not complete and cannot be restored.");
        if (!_o.RestoreEnabled) warnings.Add("Restore is turned off on this server (Backup:RestoreEnabled).");
        return Result<RestorePreviewResponse>.Success(new RestorePreviewResponse(r.Id, r.DatabaseName, r.FiscalYear, r.CreatedAtUtc, r.Type, r.SizeBytes,
            source ?? (local ? BackupRestoreSource.Local : BackupRestoreSource.GoogleDrive), local, drive, PhraseFor(target, r.Id), target, warnings));
    }

    private sealed record HistorySnapshot(List<BackupSettings> Settings, List<BackupRecord> Records, List<BackupRestoreOperation> Ops, List<BackupAuditEntry> Audit);

    public async Task<Result<RestoreResultResponse>> RestoreAsync(Guid id, RestoreBackupRequest request, CancellationToken ct = default)
    {
        var user = CurrentUserName();
        if (!currentUser.GetRoles().Contains("Admin", StringComparer.OrdinalIgnoreCase))
        {
            Audit("RestoreRejected", id, "Caller is not an Admin.");
            await db.SaveChangesAsync(ct);
            return Result<RestoreResultResponse>.Failure(Error.Forbidden("Backups.RestoreForbidden", "الاستعادة متاحة للمدير فقط."));
        }
        if (!_o.RestoreEnabled)
        {
            Audit("RestoreRejected", id, "Restore disabled by configuration.");
            await db.SaveChangesAsync(ct);
            return Result<RestoreResultResponse>.Failure(BackupErrors.RestoreDisabled());
        }
        var rec = await db.BackupRecords.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (rec is null) return Result<RestoreResultResponse>.Failure(BackupErrors.NotFound(id));
        var target = await engine.GetCurrentDatabaseNameAsync(ct);
        if (!string.Equals(request.ConfirmationPhrase?.Trim(), PhraseFor(target, id), StringComparison.Ordinal))
        {
            Audit("RestoreRejected", id, "Confirmation phrase mismatch.");
            await db.SaveChangesAsync(ct);
            return Result<RestoreResultResponse>.Failure(BackupErrors.ConfirmationMismatch());
        }
        string? copyPath = null;
        if (request.CopyDestinationId is { } copyDest)
        {
            var copy = await db.BackupCopies.AsNoTracking().FirstOrDefaultAsync(c => c.BackupId == id && c.StorageDestinationId == copyDest, ct);
            var dst = await db.BackupStorageDestinations.AsNoTracking().FirstOrDefaultAsync(d => d.Id == copyDest, ct);
            var full = copy?.Location is null || dst is null ? null : Path.GetFullPath(Path.Combine(dst.Path, copy.Location));
            if (copy is null || copy.UploadStatus != BackupDestinationStatus.Succeeded || full is null
                || !full.StartsWith(Path.GetFullPath(dst!.Path), StringComparison.Ordinal) || !File.Exists(full))
            {
                Audit("RestoreRejected", id, "Chosen copy is not available for this backup id.");
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Failure(Error.Conflict("Backups.CopyUnavailable", "هذه النسخة غير متوفرة في المكان المختار. اختار مكان تاني لنفس النسخة."));
            }
            copyPath = full;
        }
        if (copyPath is null && !CanRestoreRecord(rec)) return Result<RestoreResultResponse>.Failure(BackupErrors.NotRestorable());
        if (copyPath is not null && rec.OverallStatus is BackupOverallStatus.Failed or BackupOverallStatus.Running) return Result<RestoreResultResponse>.Failure(BackupErrors.NotRestorable());
        var settings = await LoadSettingsAsync(ct);
        if (!string.Equals(rec.DatabaseName, target, StringComparison.OrdinalIgnoreCase) || rec.InstanceId != settings.InstanceId)
        {
            Audit("RestoreRejected", id, "Wrong database or installation.");
            await db.SaveChangesAsync(ct);
            return Result<RestoreResultResponse>.Failure(BackupErrors.WrongDatabase($"{rec.DatabaseName} / {rec.InstanceId}"));
        }
        var fromLocal = copyPath is not null || request.Source == BackupRestoreSource.Local;
        if (copyPath is not null) { }
        else if (fromLocal ? !LocalFileExists(rec) : !(rec.GoogleDriveStatus == BackupDestinationStatus.Succeeded && rec.GoogleDriveFileId is not null))
            return Result<RestoreResultResponse>.Failure(BackupErrors.SourceUnavailable(request.Source));

        return await RunRestoreCoreAsync(new RestoreJob(id, request.Source,
            copyPath ?? (fromLocal ? SafeLocalPath(rec.LocalRelativePath!) : null), fromLocal ? null : rec.GoogleDriveFileId, rec.Sha256, !fromLocal && copyPath is null,
            false, request.CredentialMode, (e, pl, c) => encryptor.DecryptAsync(e, pl, c)), target, settings, user, ct);
    }

    public static string UploadPhraseFor(string database) => $"RESTORE UPLOADED FILE INTO {database}";

    public async Task<Result<UploadRestoreInfo>> GetUploadRestoreInfoAsync(CancellationToken ct = default)
    {
        var target = await engine.GetCurrentDatabaseNameAsync(ct);
        var warnings = new List<string>
        {
            $"All current data in database '{target}' will be replaced with the data in the uploaded file. Everything entered after the file was made is lost unless you restore the safety backup.",
            "A safety backup of the current data is taken first and kept. Users are blocked while the restore runs.",
            "The file and its key are checked first (authenticated decryption and an engine integrity check). The key is used from memory only and is never stored.",
            "Only backups made by the same or an older version of this application are guaranteed to work. A native SQL Server backup can only be restored on the same or a newer SQL Server version.",
            "KeepCurrent keeps this environment's current passwords and lockout. FromFile takes every login from the file: only use it when restoring a file from another environment, and expect to sign in with that environment's passwords. All sessions are signed out in both modes.",
        };
        if (!_o.RestoreEnabled) warnings.Add("Restore is turned off on this server (Backup:RestoreEnabled).");
        return Result<UploadRestoreInfo>.Success(new UploadRestoreInfo(target, UploadPhraseFor(target), _o.RestoreEnabled, warnings));
    }

    public async Task<Result<RestoreResultResponse>> RestoreFromUploadAsync(string uploadedEncPath, byte[] key, RestoreUploadRequest request, CancellationToken ct = default)
    {
        try
        {
            var user = CurrentUserName();
            var target = await engine.GetCurrentDatabaseNameAsync(ct);
            if (!currentUser.GetRoles().Contains("Admin", StringComparer.OrdinalIgnoreCase))
            {
                Audit("RestoreRejected", null, "Upload restore: caller is not an Admin.");
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Failure(Error.Forbidden("Backups.RestoreForbidden", "الاستعادة متاحة للمدير فقط."));
            }
            if (!_o.RestoreEnabled)
            {
                Audit("RestoreRejected", null, "Upload restore: disabled by configuration.");
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Failure(BackupErrors.RestoreDisabled());
            }
            if (!string.Equals(request.ConfirmationPhrase?.Trim(), UploadPhraseFor(target), StringComparison.Ordinal))
            {
                Audit("RestoreRejected", null, "Upload restore: confirmation phrase mismatch.");
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Failure(BackupErrors.ConfirmationMismatch());
            }
            BackupEncryptionHeader header;
            try { header = await encryptor.ReadHeaderAsync(uploadedEncPath, ct); }
            catch (CryptographicException ex)
            {
                Audit("RestoreRejected", null, "Upload restore: not a backup file.");
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Failure(BackupErrors.IntegrityFailed(ex.Message));
            }
            var settings = await LoadSettingsAsync(ct);
            return await RunRestoreCoreAsync(new RestoreJob(header.BackupId, BackupRestoreSource.Upload, uploadedEncPath, null, null, true,
                true, request.CredentialMode, (e, pl, c) => encryptor.DecryptWithKeyAsync(e, pl, key, c)), target, settings, user, ct);
        }
        finally
        {
            Array.Clear(key);
            TryDelete(uploadedEncPath);
        }
    }

    private sealed record RestoreJob(Guid Id, BackupRestoreSource Source, string? EncPath, string? DriveFileId, string? ExpectedSha256, bool DeleteEncAfter,
        bool CrossEnvironment, RestoreCredentialMode CredentialMode,
        Func<string, string, CancellationToken, Task<BackupEncryptionHeader>> Decrypt);

    private async Task<Result<RestoreResultResponse>> RunRestoreCoreAsync(RestoreJob job, string target, BackupSettings settings, string user, CancellationToken ct)
    {
        var id = job.Id;
        if (job.CredentialMode == RestoreCredentialMode.FromFile && !_o.AllowFromFileCredentials)
        {
            Audit("RestoreRejected", id, "FromFile credentials are not allowed on this server.");
            await db.SaveChangesAsync(ct);
            return Result<RestoreResultResponse>.Failure(BackupErrors.FromFileDisabled());
        }
        using var op = maintenance.TryBeginOperation();
        if (op is null || maintenance.IsRestoring) return Result<RestoreResultResponse>.Failure(BackupErrors.Busy());

        var oper = new BackupRestoreOperation { BackupId = id, Source = job.Source, TargetDatabase = target, Status = BackupRestoreStatus.Running, RequestedBy = user, StartedAtUtc = Now };
        db.BackupRestoreOperations.Add(oper);
        Audit("RestoreStarted", id, $"source={job.Source}");
        await db.SaveChangesAsync(ct);

        var work = Path.Combine(ApiStaging, $"restore-{oper.Id:N}");
        Directory.CreateDirectory(ApiStaging);
        var encPath = job.EncPath ?? work + ".enc";
        var plainApi = work + ".bak";
        var plainSql = Path.Combine(_o.SqlStagingDirectory, Path.GetFileName(plainApi));
        string? plainSafetyApi = null;
        try
        {
            // 1-4: exact retrieval and integrity checks. Nothing in the live database has changed yet.
            if (job.DriveFileId is not null)
            {
                await cloud.DownloadAsync(job.DriveFileId, encPath, ct);
                Audit("DownloadedFromDrive", id, null);
            }
            if (job.ExpectedSha256 is not null && !string.Equals(await Sha256Async(encPath, ct), job.ExpectedSha256, StringComparison.OrdinalIgnoreCase))
                return await Reject(oper, id, BackupErrors.IntegrityFailed("SHA-256 does not match the recorded value."), ct);
            BackupEncryptionHeader header;
            try { header = await job.Decrypt(encPath, plainApi, ct); }
            catch (CryptographicException ex) { return await Reject(oper, id, BackupErrors.IntegrityFailed("Decryption/authentication failed: " + ex.Message), ct); }
            if (!job.CrossEnvironment && (header.BackupId != id || header.InstanceId != settings.InstanceId || !string.Equals(header.DatabaseName, target, StringComparison.OrdinalIgnoreCase)))
                return await Reject(oper, id, BackupErrors.WrongDatabase("the file header does not match this backup record"), ct);
            var info = await engine.VerifyAsync(plainApi, ct);
            if (!info.Readable) return await Reject(oper, id, BackupErrors.IntegrityFailed(info.Detail ?? "engine verification failed"), ct);
            if (!job.CrossEnvironment && !string.Equals(info.DatabaseName, target, StringComparison.OrdinalIgnoreCase))
                return await Reject(oper, id, BackupErrors.WrongDatabase($"engine header says '{info.DatabaseName}'"), ct);
            Audit("RestoreVerified", id, "file checksum, authenticated decryption and engine verification passed");
            await db.SaveChangesAsync(ct);

            // 5: maintenance mode, fresh safety backup, history snapshot.
            using var maint = maintenance.BeginRestore();
            var safety = await RunBackupAsync(settings, BackupType.PreRestore, settings.Frequency, null, user, $"Safety backup before restoring {id}", forceLocal: true, ct);
            oper.SafetyBackupId = safety.Id;
            if (safety.OverallStatus != BackupOverallStatus.Succeeded && safety.LocalStatus != BackupDestinationStatus.Succeeded)
            {
                oper.Status = BackupRestoreStatus.Rejected; oper.CompletedAtUtc = Now; oper.Details = "The safety backup failed, so the restore was not started.";
                Audit("RestoreRejected", id, oper.Details);
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Failure(Error.Conflict("Backups.SafetyBackupFailed", "فشل النسخ الاحتياطي الاحترازي، لم تبدأ الاستعادة ولم يتغير شيء."));
            }
            var snap = await SnapshotAsync(ct);
            await File.WriteAllTextAsync(work + ".history.json", JsonSerializer.Serialize(new { snap.Records, snap.Ops, snap.Audit, snap.Settings }), ct);

            // 6: restore, then health check. Roll back to the safety backup if either fails.
            string? failure = null;
            string? credNote = null;
            List<CredentialRow>? creds = job.CredentialMode == RestoreCredentialMode.KeepCurrent ? await CredentialPreserver.CaptureAsync(db, ct) : null;
            AccessSnapshot? access = job.CredentialMode == RestoreCredentialMode.KeepCurrent ? await CredentialPreserver.CaptureAccessAsync(db, ct) : null;
            try
            {
                await engine.RestoreAsync(target, plainSql, ct);
                await ResetContextAsync();
                var (ok, detail) = await engine.HealthCheckAsync(target, ct);
                if (!ok) failure = "Health check failed after restore: " + detail;
            }
            catch (Exception ex) { failure = $"{ex.GetType().Name}: {ex.Message}"; logger.LogError(ex, "Restore of {BackupId} failed.", id); }

            if (failure is null)
            {
                // A restored database brings back the credential hashes, security stamps and refresh tokens of its moment in time.
                // Revoke every session now so nothing issued before or inside the backup keeps working after the restore.
                try
                {
                    if (creds is not null) credNote = (await CredentialPreserver.ReapplyAsync(db, creds, ct)).Summary();
                    if (access is not null) credNote += " " + (await CredentialPreserver.ReapplyAccessAsync(db, access, ct));
                    await SessionInvalidator.InvalidateAllAsync(db, ct);
                }
                catch (Exception ex) { logger.LogError(ex, "Could not invalidate sessions after restore {BackupId}.", id); failure = "Sessions could not be invalidated after restore: " + ex.Message; }
            }

            if (failure is null)
            {
                await ReinsertHistoryAsync(snap, ct);
                oper = await db.BackupRestoreOperations.FirstAsync(x => x.Id == oper.Id, ct);
                oper.Status = BackupRestoreStatus.Succeeded; oper.CompletedAtUtc = Now; oper.Details = Trunc("Restored and health check passed. " + (credNote ?? "Logins were taken from the backup file; all sessions revoked."), 1900);
                Audit("RestoreSucceeded", id, $"safetyBackup={safety.Id}");
                await db.SaveChangesAsync(ct);
                return Result<RestoreResultResponse>.Success(new RestoreResultResponse(oper.Id, id, BackupRestoreStatus.Succeeded, safety.Id, "تمت الاستعادة بنجاح."));
            }

            var rolledBack = false;
            string? rbErr = null;
            try
            {
                plainSafetyApi = Path.Combine(ApiStaging, $"rollback-{oper.Id:N}.bak");
                var safetyEnc = SafeLocalPath(safety.LocalRelativePath!);
                await encryptor.DecryptAsync(safetyEnc, plainSafetyApi, CancellationToken.None);
                await engine.RestoreAsync(target, Path.Combine(_o.SqlStagingDirectory, Path.GetFileName(plainSafetyApi)), CancellationToken.None);
                await ResetContextAsync();
                rolledBack = (await engine.HealthCheckAsync(target, CancellationToken.None)).Ok;
            }
            catch (Exception ex) { rbErr = ex.Message; logger.LogError(ex, "Rollback after failed restore {BackupId} failed.", id); }
            try { await ReinsertHistoryAsync(snap, CancellationToken.None); } catch (Exception ex) { logger.LogError(ex, "Could not re-insert backup history after rollback."); }
            oper = await db.BackupRestoreOperations.FirstAsync(x => x.Id == oper.Id, CancellationToken.None);
            oper.Status = rolledBack ? BackupRestoreStatus.FailedRolledBack : BackupRestoreStatus.FailedRollbackFailed;
            oper.CompletedAtUtc = Now;
            oper.Details = Trunc(failure + (rolledBack ? " | Rolled back to the safety backup." : $" | ROLLBACK FAILED{(rbErr is null ? "" : ": " + rbErr)}. Restore the safety backup {safety.Id} manually."), 2000);
            Audit(rolledBack ? "RestoreFailedRolledBack" : "RestoreFailedRollbackFailed", id, oper.Details);
            await db.SaveChangesAsync(CancellationToken.None);
            return Result<RestoreResultResponse>.Success(new RestoreResultResponse(oper.Id, id, oper.Status, safety.Id,
                rolledBack ? "فشلت الاستعادة وتم الرجوع إلى حالة ما قبل الاستعادة." : "فشلت الاستعادة وفشل الرجوع. استخدم النسخة الاحترازية يدوياً."));
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Restore of {BackupId} failed before any change was made.", id);
            oper = await db.BackupRestoreOperations.FirstAsync(x => x.Id == oper.Id, CancellationToken.None);
            oper.Status = BackupRestoreStatus.Rejected; oper.CompletedAtUtc = Now; oper.Details = Trunc($"{ex.GetType().Name}: {ex.Message}", 1900);
            Audit("RestoreRejected", id, oper.Details);
            await db.SaveChangesAsync(CancellationToken.None);
            return Result<RestoreResultResponse>.Failure(Error.Failure("Backups.RestoreFailed", "تعذر تنفيذ الاستعادة قبل أي تغيير على البيانات: " + ex.Message));
        }
        finally
        {
            TryDelete(plainApi); TryDelete(work + ".history.json");
            if (job.DeleteEncAfter) TryDelete(encPath);
            if (plainSafetyApi is not null) TryDelete(plainSafetyApi);
            // Sweep every staging file of THIS operation (decrypted copies and any engine side files such as -wal/-shm).
            foreach (var dir in new[] { ApiStaging, _o.SqlStagingDirectory }.Distinct())
            {
                try
                {
                    if (!Directory.Exists(dir)) continue;
                    foreach (var f in Directory.EnumerateFiles(dir, $"*{oper.Id:N}*")) TryDelete(f);
                }
                catch (Exception ex) { logger.LogWarning(ex, "Could not sweep restore staging files."); }
            }
        }
    }

    private async Task<Result<RestoreResultResponse>> Reject(BackupRestoreOperation oper, Guid id, Error error, CancellationToken ct)
    {
        oper.Status = BackupRestoreStatus.Rejected; oper.CompletedAtUtc = Now; oper.Details = Trunc(error.Description, 1900);
        Audit("RestoreRejected", id, error.Description);
        await db.SaveChangesAsync(ct);
        return Result<RestoreResultResponse>.Failure(error);
    }

    private async Task<HistorySnapshot> SnapshotAsync(CancellationToken ct) => new(
        await db.BackupSettings.AsNoTracking().ToListAsync(ct), await db.BackupRecords.AsNoTracking().ToListAsync(ct),
        await db.BackupRestoreOperations.AsNoTracking().ToListAsync(ct), await db.BackupAuditEntries.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct));

    private async Task ResetContextAsync()
    {
        db.ChangeTracker.Clear();
        await db.Database.CloseConnectionAsync();
    }

    /// <summary>A restored database carries the history of the moment it was backed up. The current history is the truth, so it replaces that.</summary>
    private async Task ReinsertHistoryAsync(HistorySnapshot snap, CancellationToken ct)
    {
        await ResetContextAsync();
        await db.BackupAuditEntries.ExecuteDeleteAsync(ct);
        await db.BackupRestoreOperations.ExecuteDeleteAsync(ct);
        await db.BackupRecords.ExecuteDeleteAsync(ct);
        await db.BackupSettings.ExecuteDeleteAsync(ct);
        db.BackupSettings.AddRange(snap.Settings);
        db.BackupRecords.AddRange(snap.Records);
        db.BackupRestoreOperations.AddRange(snap.Ops);
        foreach (var a in snap.Audit) { a.Id = 0; db.BackupAuditEntries.Add(a); }
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
    }

    // ---------- reindex and test restore ----------

    public async Task<int> ReindexFromManifestsAsync(CancellationToken ct = default)
    {
        if (!Directory.Exists(LocalRoot)) return 0;
        var s = await LoadSettingsAsync(ct);
        var known = (await db.BackupRecords.Select(x => x.Id).ToListAsync(ct)).ToHashSet();
        var added = 0;
        foreach (var file in Directory.EnumerateFiles(LocalRoot, "*.manifest.json", SearchOption.AllDirectories))
        {
            try
            {
                var m = JsonSerializer.Deserialize<BackupManifest>(await File.ReadAllTextAsync(file, ct));
                if (m is null || known.Contains(m.Id) || m.InstanceId != s.InstanceId) continue;
                var enc = file[..^".manifest.json".Length];
                if (!File.Exists(enc)) continue;
                db.BackupRecords.Add(new BackupRecord
                {
                    Id = m.Id, DatabaseName = m.DatabaseName, InstanceId = m.InstanceId, FiscalYear = m.FiscalYear, Type = m.Type, Frequency = m.Frequency,
                    CreatedAtUtc = m.CreatedAtUtc, CompletedAtUtc = m.CreatedAtUtc, FileName = m.FileName, LocalRelativePath = Path.GetRelativePath(Path.GetFullPath(LocalRoot), enc),
                    SizeBytes = m.SizeBytes, Sha256 = m.Sha256, EncryptionKeyId = m.KeyId, LocalStatus = BackupDestinationStatus.Succeeded,
                    GoogleDriveStatus = m.GoogleDriveFileId is null ? BackupDestinationStatus.NotRequested : BackupDestinationStatus.Succeeded, GoogleDriveFileId = m.GoogleDriveFileId,
                    VerificationStatus = BackupVerificationStatus.NotVerified, OverallStatus = BackupOverallStatus.Succeeded, CreatedBy = "reindex",
                });
                Audit("Reindexed", m.Id, "Recovered from manifest file.");
                added++;
            }
            catch (Exception ex) { logger.LogWarning(ex, "Skipping unreadable manifest."); }
        }
        if (added > 0) await db.SaveChangesAsync(ct);
        return added;
    }

    public async Task<bool> RunPeriodicTestRestoreAsync(CancellationToken ct = default)
    {
        if (_o.TestRestoreEveryDays <= 0) return false;
        var since = Now.AddDays(-_o.TestRestoreEveryDays);
        if (await db.BackupAuditEntries.AnyAsync(x => (x.Action == "TestRestoreSucceeded" || x.Action == "TestRestoreFailed") && x.OccurredOnUtc >= since, ct)) return false;
        var rec = (await db.BackupRecords.Where(x => x.OverallStatus == BackupOverallStatus.Succeeded && x.LocalStatus == BackupDestinationStatus.Succeeded && x.Type != BackupType.PreRestore && x.Kind == BackupMode.NativeSql).ToListAsync(ct))
            .OrderByDescending(x => x.CreatedAtUtc).FirstOrDefault();
        if (rec is null) return false;
        using var op = maintenance.TryBeginOperation();
        if (op is null || maintenance.IsRestoring) return false;
        var plain = Path.Combine(ApiStaging, $"test-{rec.Id:N}.bak");
        try
        {
            Directory.CreateDirectory(ApiStaging);
            await encryptor.DecryptAsync(SafeLocalPath(rec.LocalRelativePath!), plain, ct);
            await engine.TestRestoreAsync(rec.DatabaseName, Path.Combine(_o.SqlStagingDirectory, Path.GetFileName(plain)), ct);
            rec.VerificationStatus = BackupVerificationStatus.TestRestored;
            Audit("TestRestoreSucceeded", rec.Id, "Restored into an isolated test database and dropped it.", "system");
        }
        catch (Exception ex)
        {
            Audit("TestRestoreFailed", rec.Id, Trunc($"{ex.GetType().Name}: {ex.Message}", 1500), "system");
            logger.LogError(ex, "Test restore of {BackupId} failed.", rec.Id);
        }
        finally { TryDelete(plain); }
        await db.SaveChangesAsync(ct);
        return true;
    }
}
