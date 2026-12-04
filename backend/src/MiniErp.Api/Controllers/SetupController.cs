using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using MiniErp.Api.Extensions;
using MiniErp.Application.Features.Setup;
using MiniErp.Infrastructure.Services.Backups;

namespace MiniErp.Api.Controllers;

[AllowAnonymous]
public sealed class SetupController(ISetupService setupService)
    : ApiControllerBase
{
    [HttpGet("status")]
    [ProducesResponseType<SetupStatusResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStatus(
        CancellationToken cancellationToken)
    {
        var result = await setupService.GetStatusAsync(cancellationToken);
        return this.ToActionResult(result);
    }

    /// <summary>
    /// First-run import: take the data from a backup file instead of starting
    /// empty. Multipart: file (the encrypted backup), keyFile (the base64 key of
    /// the environment that made it). Refuses when the database is not empty.
    /// </summary>
    [HttpPost("restore-backup")]
    [MiniErp.Api.Security.SetupImportGate]
    [RequestSizeLimit(4L * 1024 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 4L * 1024 * 1024 * 1024)]
    [ProducesResponseType<SetupImportResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> RestoreBackup(
        IFormFile? file,
        IFormFile? keyFile,
        [FromHeader(Name = "X-Setup-Token")] string? setupToken,
        [FromServices] IWebHostEnvironment environment,
        [FromServices] IOptions<BackupOptions> backupOptions,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0 || keyFile is null || keyFile.Length == 0 || keyFile.Length > 4096)
        {
            return BadRequest(new { error = "Both the backup file and its key file are required." });
        }

        byte[] key;
        try
        {
            using var reader = new StreamReader(keyFile.OpenReadStream());
            key = Convert.FromBase64String((await reader.ReadToEndAsync(cancellationToken)).Trim());
            if (key.Length != 32) return BadRequest(new { error = "The key file must hold a 32-byte key in base64." });
        }
        catch (FormatException)
        {
            return BadRequest(new { error = "The key file must hold a 32-byte key in base64." });
        }

        var directory = backupOptions.Value.StagingApiPath(environment.ContentRootPath);
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, $"setup-upload-{Guid.NewGuid():N}.enc");

        try
        {
            await using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true);
            await file.CopyToAsync(stream, cancellationToken);
        }
        catch
        {
            try { System.IO.File.Delete(path); } catch { /* nothing left to clean */ }
            Array.Clear(key);
            throw;
        }

        var result = await setupService.ImportFromBackupAsync(path, key, setupToken, cancellationToken);

        // A refused import leaves nothing behind: the staged upload goes as soon
        // as the gate says no, and the successful path deletes it after restore.
        if (result.IsFailure)
        {
            try { System.IO.File.Delete(path); } catch { /* nothing left to clean */ }
        }

        return this.ToActionResult(result);
    }

    [HttpPost("initialize")]
    [ProducesResponseType<SetupInitializeResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Initialize(
        SetupInitializeRequest request,
        CancellationToken cancellationToken)
    {
        var result = await setupService.InitializeAsync(
            request,
            cancellationToken);
        return this.ToActionResult(result);
    }
}
