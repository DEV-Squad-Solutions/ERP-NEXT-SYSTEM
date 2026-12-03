using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Api.Extensions;
using MiniErp.Application.Common.Models;
using MiniErp.Application.Features.Backups;
using MiniErp.Domain.Entities.Backups;

namespace MiniErp.Api.Controllers;

/// <summary>Admin-only backup scheduling, history and restore. Restore additionally needs Backup:RestoreEnabled and a typed confirmation.</summary>
[Authorize(Roles = "Admin")]
public sealed class BackupsController(IBackupService service) : ApiControllerBase
{
    [HttpGet("settings")]
    public async Task<IActionResult> GetSettings(CancellationToken ct) => this.ToActionResult(await service.GetSettingsAsync(ct));

    [HttpPut("settings")]
    public async Task<IActionResult> UpdateSettings([FromBody] BackupSettingsRequest request, CancellationToken ct) =>
        this.ToActionResult(await service.UpdateSettingsAsync(request, ct));

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard(CancellationToken ct) => this.ToActionResult(await service.GetDashboardAsync(ct));

    [HttpGet]
    public async Task<IActionResult> History([FromQuery] PaginationRequest pagination, [FromQuery] BackupHistoryFilter filter, CancellationToken ct) =>
        this.ToActionResult(await service.GetHistoryAsync(pagination, filter, ct));

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct) => this.ToActionResult(await service.GetByIdAsync(id, ct));

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBackupRequest request, CancellationToken ct) =>
        this.ToActionResult(await service.CreateManualBackupAsync(request, ct));

    [MiniErp.Api.Extensions.RequireStepUp("backups.delete")]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) =>
        this.ToActionResult(await service.DeleteBackupAsync(id, ct));

    /// <summary>Downloads the encrypted backup file as it is stored on the server (still AES-GCM encrypted).</summary>
    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var result = await service.GetDownloadAsync(id, ct);
        if (result.IsFailure) return this.ToActionResult(result);
        var file = result.Value;
        return PhysicalFile(file.AbsolutePath, "application/octet-stream", file.FileName);
    }

    [HttpGet("restore-upload/info")]
    public async Task<IActionResult> RestoreUploadInfo(CancellationToken ct) =>
        this.ToActionResult(await service.GetUploadRestoreInfoAsync(ct));

    /// <summary>Restore from an uploaded backup file and the key file of the environment that made it. Multipart: file, keyFile, confirmationPhrase, credentialMode.</summary>
    [MiniErp.Api.Extensions.RequireStepUp("backups.restore")]
    [HttpPost("restore-upload")]
    [RequestSizeLimit(4L * 1024 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 4L * 1024 * 1024 * 1024)]
    public async Task<IActionResult> RestoreUpload(IFormFile? file, IFormFile? keyFile, [FromForm] string? confirmationPhrase,
        [FromForm] RestoreCredentialMode credentialMode, [FromServices] IWebHostEnvironment env, [FromServices] Microsoft.Extensions.Options.IOptions<MiniErp.Infrastructure.Services.Backups.BackupOptions> opts, CancellationToken ct)
    {
        if (file is null || file.Length == 0 || keyFile is null || keyFile.Length == 0 || keyFile.Length > 4096)
            return BadRequest(new { error = "Both the backup file and its key file are required." });
        byte[] key;
        try
        {
            using var r = new StreamReader(keyFile.OpenReadStream());
            key = Convert.FromBase64String((await r.ReadToEndAsync(ct)).Trim());
            if (key.Length != 32) return BadRequest(new { error = "The key file must hold a 32-byte key in base64." });
        }
        catch (FormatException) { return BadRequest(new { error = "The key file must hold a 32-byte key in base64." }); }
        var dir = opts.Value.StagingApiPath(env.ContentRootPath);
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, $"upload-{Guid.NewGuid():N}.enc");
        try
        {
            await using (var fs = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
                await file.CopyToAsync(fs, ct);
        }
        catch { try { System.IO.File.Delete(path); } catch { } Array.Clear(key); throw; }
        // The service deletes the uploaded file and clears the key on success and on failure.
        return this.ToActionResult(await service.RestoreFromUploadAsync(path, key, new RestoreUploadRequest(confirmationPhrase ?? "", credentialMode), ct));
    }

    [HttpGet("{id:guid}/restore-preview")]
    public async Task<IActionResult> RestorePreview(Guid id, [FromQuery] BackupRestoreSource? source, CancellationToken ct) =>
        this.ToActionResult(await service.PreviewRestoreAsync(id, source, ct));

    [MiniErp.Api.Extensions.RequireStepUp("backups.restore")]
    [HttpPost("{id:guid}/restore")]
    public async Task<IActionResult> Restore(Guid id, [FromBody] RestoreBackupRequest request, CancellationToken ct) =>
        this.ToActionResult(await service.RestoreAsync(id, request, ct));

    [HttpGet("audit")]
    public async Task<IActionResult> Audit([FromQuery] PaginationRequest pagination, [FromQuery] Guid? backupId, CancellationToken ct) =>
        this.ToActionResult(await service.GetAuditAsync(pagination, backupId, ct));

    [HttpPost("reindex")]
    public async Task<IActionResult> Reindex(CancellationToken ct) => Ok(new { added = await service.ReindexFromManifestsAsync(ct) });
}
