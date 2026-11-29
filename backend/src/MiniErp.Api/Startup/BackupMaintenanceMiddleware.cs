using MiniErp.Application.Features.Backups;

namespace MiniErp.Api.Startup;

/// <summary>While a restore runs the database is being replaced: answer 503 instead of failing half-way.</summary>
public sealed class BackupMaintenanceMiddleware(RequestDelegate next, IBackupMaintenanceState state)
{
    public Task InvokeAsync(HttpContext context)
    {
        if (state.IsRestoring && !IsAllowed(context.Request.Path))
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            context.Response.Headers["Retry-After"] = "60";
            return context.Response.WriteAsJsonAsync(new { status = "Maintenance", message = "النظام في وضع الصيانة بسبب استعادة نسخة احتياطية. حاول بعد دقائق." });
        }
        return next(context);
    }

    private static bool IsAllowed(PathString path) =>
        path.StartsWithSegments("/health") || path.Value?.Contains("/Backups", StringComparison.OrdinalIgnoreCase) == true;
}
