using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Api.Extensions;
using MiniErp.Application.Features.Backups;

namespace MiniErp.Api.Controllers;

/// <summary>Admin-only. The backup encryption key made by the app. Reveal and rotate need the admin's password again.</summary>
[Route("api/v{version:apiVersion}/backups/key")]
[Authorize(Roles = "Admin")]
public sealed class BackupKeyController(IBackupKeyService service) : ApiControllerBase
{
    [HttpGet] public async Task<IActionResult> Status(CancellationToken ct) => this.ToActionResult(await service.GetStatusAsync(ct));
    [HttpPost("ensure")] public async Task<IActionResult> Ensure(CancellationToken ct) => this.ToActionResult(await service.EnsureAsync(ct));
    [HttpPost("rotate")] public async Task<IActionResult> Rotate([FromBody] BackupKeyPasswordRequest r, CancellationToken ct) => this.ToActionResult(await service.RotateAsync(r, ct));
    [HttpPost("reveal")] public async Task<IActionResult> Reveal([FromBody] BackupKeyPasswordRequest r, CancellationToken ct) => this.ToActionResult(await service.RevealAsync(r, ct));
}
