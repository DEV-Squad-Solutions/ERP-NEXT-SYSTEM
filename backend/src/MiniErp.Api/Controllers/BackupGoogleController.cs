using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using MiniErp.Api.Extensions;
using MiniErp.Application.Features.Backups;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Api.Controllers;

/// <summary>Admin-only Google Drive connection for backups (OAuth). The callback is anonymous because Google redirects the browser to it; it only acts on a valid one-time state.</summary>
[Route("api/v{version:apiVersion}/backups/google")]
public sealed class BackupGoogleController(IGoogleConnectionService service, IOptions<BackupOptions> options) : ApiControllerBase
{
    private string RedirectUri
    {
        get
        {
            var baseUrl = options.Value.GoogleDrive.PublicBaseUrl?.TrimEnd('/');
            if (string.IsNullOrWhiteSpace(baseUrl)) baseUrl = $"{Request.Scheme}://{Request.Host}";
            return $"{baseUrl}/api/v1/backups/google/callback";
        }
    }

    [Authorize(Roles = "Admin")] [HttpGet]
    public async Task<IActionResult> Status(CancellationToken ct) => this.ToActionResult(await service.GetStatusAsync(RedirectUri, ct));

    [Authorize(Roles = "Admin")] [HttpPut("client")]
    public async Task<IActionResult> SaveClient([FromBody] GoogleClientRequest r, CancellationToken ct) => this.ToActionResult(await service.SaveClientAsync(r, RedirectUri, ct));

    [Authorize(Roles = "Admin")] [HttpPost("connect")]
    public async Task<IActionResult> Connect([FromBody] GoogleConnectRequest r, CancellationToken ct) => this.ToActionResult(await service.BeginAsync(r, RedirectUri, ct));

    [Authorize(Roles = "Admin")] [HttpDelete]
    public async Task<IActionResult> Disconnect(CancellationToken ct) => this.ToActionResult(await service.DisconnectAsync(RedirectUri, ct));

    [AllowAnonymous] [HttpGet("callback")]
    public async Task<IActionResult> Callback([FromQuery] string? code, [FromQuery] string? state, [FromQuery] string? error, CancellationToken ct)
    {
        var r = await service.CompleteAsync(code, state, error, RedirectUri, ct);
        if (string.IsNullOrEmpty(r.ReturnUrl)) return Content("Invalid or expired request. Start the connection again from the app.", "text/plain");
        var sep = r.ReturnUrl.Contains('?') ? "&" : "?";
        return Redirect(r.Success ? $"{r.ReturnUrl}{sep}google=connected" : $"{r.ReturnUrl}{sep}google=error&reason={Uri.EscapeDataString(r.Reason ?? "error")}");
    }
}
