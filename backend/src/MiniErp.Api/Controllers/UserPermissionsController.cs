using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MiniErp.Api.Extensions;
using MiniErp.Application.Features.UserPermissions;

namespace MiniErp.Api.Controllers;

/// <summary>Extra per-user permissions. Anyone can read their own; only Admin reads or sets another user's.</summary>
public sealed class UserPermissionsController(IUserPermissionService service) : ApiControllerBase
{
    [HttpGet("definitions")] public IActionResult Definitions() => Ok(service.Definitions());

    [HttpGet("me")]
    public async Task<IActionResult> Mine(CancellationToken ct) => this.ToActionResult(await service.GetMineAsync(ct));

    [Authorize(Roles = "Admin")] [HttpGet("users/{userId:guid}")]
    public async Task<IActionResult> ForUser(Guid userId, CancellationToken ct) => this.ToActionResult(await service.GetForUserAsync(userId, ct));

    [Authorize(Roles = "Admin")] [RequireStepUp("user-permissions.set")] [HttpPut("users/{userId:guid}")]
    public async Task<IActionResult> Set(Guid userId, UserPermissionsRequest request, CancellationToken ct) => this.ToActionResult(await service.SetForUserAsync(userId, request, ct));
}
