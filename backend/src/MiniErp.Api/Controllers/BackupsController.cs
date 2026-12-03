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
