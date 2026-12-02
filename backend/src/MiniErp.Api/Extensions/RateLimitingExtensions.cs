using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using MiniErp.Api.Errors;

namespace MiniErp.Api.Extensions;

/// <summary>
/// Sliding-window rate limiting. The window slides in segments, so there is no burst at a window boundary
/// (a fixed window lets a client send the limit twice in a row around the reset).
/// - "auth" policy (login, registration): strict, per client IP.
/// - Everything else: generous, per signed-in user (so one busy user, or an office behind one IP, does not
///   use up everyone else's allowance). Requests without a user fall back to a smaller per-IP allowance.
/// Must run after UseAuthentication so the user is known, and after UseForwardedHeaders so the IP is the real client.
/// </summary>
public static class RateLimitingExtensions
{
    public const string AuthPolicy = "auth";
    public const int Segments = 6;

    public static IServiceCollection AddApiRateLimiting(this IServiceCollection services, IConfiguration config)
    {
        var window = TimeSpan.FromMinutes(1);
        var auth = config.GetValue("RateLimiting:AuthPermitPerMinute", 20);
        var perUser = config.GetValue("RateLimiting:GlobalPermitPerMinute", 1200);
        var perIp = config.GetValue("RateLimiting:AnonymousPermitPerMinute", 300);

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = WriteRejectedAsync;

            options.AddPolicy(AuthPolicy, ctx => RateLimitPartition.GetSlidingWindowLimiter(
                "auth:" + ClientIp(ctx), _ => Sliding(auth, window)));

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
            {
                if (ctx.Request.Path.StartsWithSegments("/health")) return RateLimitPartition.GetNoLimiter("health");
                var user = UserKey(ctx);
                return user is not null
                    ? RateLimitPartition.GetSlidingWindowLimiter("user:" + user, _ => Sliding(perUser, window))
                    : RateLimitPartition.GetSlidingWindowLimiter("ip:" + ClientIp(ctx), _ => Sliding(perIp, window));
            });
        });
        return services;
    }

    private static SlidingWindowRateLimiterOptions Sliding(int permits, TimeSpan window) => new()
    {
        PermitLimit = permits,
        Window = window,
        SegmentsPerWindow = Segments,
        QueueLimit = 0,
        AutoReplenishment = true,
    };

    private static string ClientIp(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    private static string? UserKey(HttpContext ctx)
    {
        if (ctx.User.Identity?.IsAuthenticated != true) return null;
        return ctx.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? ctx.User.FindFirstValue("sub");
    }

    private static async ValueTask WriteRejectedAsync(OnRejectedContext context, CancellationToken ct)
    {
        var http = context.HttpContext;
        var retry = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var ra)
            ? ra
            : TimeSpan.FromSeconds(60.0 / Segments);
        var seconds = Math.Max(1, (int)Math.Ceiling(retry.TotalSeconds));
        http.Response.Headers.RetryAfter = seconds.ToString(System.Globalization.CultureInfo.InvariantCulture);
        await ApiErrorResponseFactory.WriteAsync(http, ApiErrorResponseFactory.FromStatusCode(http, StatusCodes.Status429TooManyRequests), ct);
    }
}
