using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Api.Extensions;
using MiniErp.Application.Features.Backups;

namespace MiniErp.Api.Controllers;

/// <summary>Admin-only management of backup storage destinations. No secrets are accepted or returned.</summary>
[Authorize(Roles = "Admin")]
[Route("api/v{version:apiVersion}/backup-destinations")]
public sealed class BackupDestinationsController(IStorageDestinationService service) : ApiControllerBase
{
    [HttpGet] public async Task<IActionResult> List(CancellationToken ct) => this.ToActionResult(await service.ListAsync(ct));
    [HttpPost] public async Task<IActionResult> Add([FromBody] StorageDestinationRequest r, CancellationToken ct) => this.ToActionResult(await service.AddAsync(r, ct));
    [HttpPut("{id:guid}")] public async Task<IActionResult> Update(Guid id, [FromBody] StorageDestinationRequest r, CancellationToken ct) => this.ToActionResult(await service.UpdateAsync(id, r, ct));
    [HttpPost("{id:guid}/enable")] public async Task<IActionResult> Enable(Guid id, CancellationToken ct) => this.ToActionResult(await service.SetEnabledAsync(id, true, ct));
    [HttpPost("{id:guid}/disable")] public async Task<IActionResult> Disable(Guid id, CancellationToken ct) => this.ToActionResult(await service.SetEnabledAsync(id, false, ct));
    [HttpPost("{id:guid}/test")] public async Task<IActionResult> Test(Guid id, CancellationToken ct) => this.ToActionResult(await service.TestAsync(id, ct));
    [HttpGet("copies/{backupId:guid}")] public async Task<IActionResult> Copies(Guid backupId, CancellationToken ct) => this.ToActionResult(await service.ListCopiesAsync(backupId, ct));
    [HttpDelete("{id:guid}")] public async Task<IActionResult> Remove(Guid id, CancellationToken ct) => this.ToActionResult(await service.RemoveAsync(id, ct));
}
