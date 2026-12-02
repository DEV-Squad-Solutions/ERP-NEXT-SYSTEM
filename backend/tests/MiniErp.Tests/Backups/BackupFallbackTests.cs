using MiniErp.Application.Common.Models;
using MiniErp.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Tests.Backups;

public sealed class BackupFallbackTests
{
    /// <summary>Behaves like BackupEngineRouter after the host refused native BACKUP: the backup works, and the engine says it fell back and why.</summary>
    private sealed class FellBackEngine(IDatabaseBackupEngine inner, string reason) : IDatabaseBackupEngine
    {
        public BackupMode? FallbackMode { get; private set; }
        public string? FallbackReason { get; private set; }
        public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) => inner.GetCurrentDatabaseNameAsync(ct);
        public async Task BackupAsync(string d, string p, CancellationToken ct) { await inner.BackupAsync(d, p, ct); FallbackMode = BackupMode.Logical; FallbackReason = reason; }
        public Task<BackupFileInfo> VerifyAsync(string p, CancellationToken ct) => inner.VerifyAsync(p, ct);
        public Task RestoreAsync(string d, string p, CancellationToken ct) => inner.RestoreAsync(d, p, ct);
        public Task TestRestoreAsync(string d, string p, CancellationToken ct) => inner.TestRestoreAsync(d, p, ct);
        public Task<(bool Ok, string Detail)> HealthCheckAsync(string d, CancellationToken ct) => inner.HealthCheckAsync(d, ct);
    }

    private sealed class DeniedEngine(string message) : IDatabaseBackupEngine
    {
        public Task<string> GetCurrentDatabaseNameAsync(CancellationToken ct) => Task.FromResult("MiniErp_Test");
        public Task BackupAsync(string d, string p, CancellationToken ct) => throw new InvalidOperationException(message);
        public Task<BackupFileInfo> VerifyAsync(string p, CancellationToken ct) => Task.FromResult(new BackupFileInfo("", false, "n/a"));
        public Task RestoreAsync(string d, string p, CancellationToken ct) => Task.CompletedTask;
        public Task TestRestoreAsync(string d, string p, CancellationToken ct) => Task.CompletedTask;
        public Task<(bool Ok, string Detail)> HealthCheckAsync(string d, CancellationToken ct) => Task.FromResult((true, "ok"));
    }

    private static BackupService Service(BackupHarness h, ApplicationDbContext db, IDatabaseBackupEngine engine) => new(db, engine, h.Cloud,
        new AesGcmBackupEncryptor(Microsoft.Extensions.Options.Options.Create(h.Options)), h.Maintenance, Microsoft.Extensions.Options.Options.Create(h.Options),
        new TestUser("Admin"), h.Clock, new TestEnv(h.Dir), NullLogger<BackupService>.Instance);

    [Fact]
    public async Task NativeRefusedByHost_BackupSucceedsAsLogical_ReasonShown_ModeSwitched()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        h.SetContent("fallback-v1");
        var svc = Service(h, db, new FellBackEngine(h.Engine, "SqlException: BACKUP DATABASE permission denied in database 'master'."));

        var r = await svc.CreateManualBackupAsync(new CreateBackupRequest("fallback", true));
        Assert.True(r.IsSuccess, r.IsFailure ? r.Error.Description : "");
        Assert.Equal(BackupOverallStatus.Succeeded, r.Value.OverallStatus);
        Assert.Equal(BackupMode.Logical, r.Value.Kind);
        Assert.False(r.Value.CanRestore);
        Assert.StartsWith("Note:", r.Value.ErrorDetails);
        Assert.Contains("permission denied", r.Value.ErrorDetails);
        Assert.False(string.IsNullOrWhiteSpace(r.Value.FailureHint));

        var s = (await Service(h, db, h.Engine).GetSettingsAsync()).Value;
        Assert.Equal(BackupMode.Logical, s.Mode); // later runs do not retry the refused native command
        Assert.True(await db.BackupAuditEntries.AnyAsync(x => x.Action == "BackupModeChanged"));
    }

    [Fact]
    public async Task FailedBackup_ShowsRealReason_AndArabicHint()
    {
        using var h = new BackupHarness();
        await using var db = h.NewContext();
        var svc = Service(h, db, new DeniedEngine("BACKUP DATABASE permission denied in database 'master'."));

        var r = await svc.CreateManualBackupAsync(new CreateBackupRequest("denied", true));
        Assert.True(r.IsSuccess);
        Assert.Equal(BackupOverallStatus.Failed, r.Value.OverallStatus);
        Assert.Contains("permission denied", r.Value.ErrorDetails);
        Assert.Contains("BACKUP", r.Value.FailureHint);

        var hist = (await svc.GetHistoryAsync(new PaginationRequest(), new BackupHistoryFilter())).Value;
        var row = Assert.Single(hist.Items);
        Assert.Equal(r.Value.FailureHint, row.FailureHint);
    }

    [Theory]
    [InlineData("SqlException: Cannot open backup device 'x'. Operating system error 5(Access is denied.)", "BACKUP")]
    [InlineData("CryptographicException: key file missing", "مفتاح التشفير")]
    [InlineData("UnauthorizedAccessException: Access to the path 'C:\\b' is denied.", "صلاحية الكتابة")]
    [InlineData("Interrupted (the service stopped before this backup finished).", "توقفت الخدمة")]
    [InlineData("Note: native BACKUP failed, the app-level backup was used instead. Reason: x", "تنبيه")]
    [InlineData("Drive: HttpRequestException: down", "Google Drive")]
    [InlineData("something unexpected", "تعذر تحديد السبب")]
    public void Advisor_ExplainsKnownCauses(string error, string expected) => Assert.Contains(expected, BackupFailureAdvisor.Explain(error));

    [Fact]
    public void Advisor_NullForNoError() => Assert.Null(BackupFailureAdvisor.Explain(null));
}
