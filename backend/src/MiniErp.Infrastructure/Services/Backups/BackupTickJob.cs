using Microsoft.Extensions.Logging;
using MiniErp.Application.Features.Backups;

namespace MiniErp.Infrastructure.Services.Backups;

public sealed class BackupTickJob(IBackupService backups, ILogger<BackupTickJob> logger) : IBackupTickJob
{
    public async Task TickAsync(CancellationToken ct)
    {
        try
        {
            if (await backups.RunDueScheduledBackupAsync(ct)) logger.LogInformation("Scheduled backup ran.");
            await backups.RunPeriodicTestRestoreAsync(ct);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Backup tick failed.");
        }
    }
}
