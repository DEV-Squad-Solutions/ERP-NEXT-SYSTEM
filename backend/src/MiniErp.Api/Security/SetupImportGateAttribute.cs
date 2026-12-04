using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using MiniErp.Infrastructure.Services.Setup;

namespace MiniErp.Api.Security;

/// <summary>
/// Refuses the first-run import before the request body is accepted.
///
/// The endpoint is anonymous and takes a multi-gigabyte upload, so the cheap
/// decisions have to be made before the body is read: the installation must
/// allow the import, it must not be a hosted/live deployment, and the setup
/// token must match. A refused caller gets a 403 with <c>Connection: close</c>,
/// so the server stops reading and drops the connection instead of filling the
/// disk with a body it will never use.
///
/// The blank-target check is NOT here: it needs the target database, so it runs
/// inside the import itself (see ISetupImportGuard). This attribute is the
/// first line; the guard repeats the same three conditions as the second.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class SetupImportGateAttribute : Attribute, IAsyncAuthorizationFilter
{
    public Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var services = context.HttpContext.RequestServices;
        var configuration = services.GetRequiredService<IConfiguration>();

        var refusal = Decide(
            configuration,
            context.HttpContext.Request.Headers["X-Setup-Token"].ToString());

        if (refusal is null)
        {
            return Task.CompletedTask;
        }

        // Do not keep the connection alive for a body we are not going to read.
        context.HttpContext.Response.Headers.Connection = "close";

        context.Result = new ObjectResult(new Dictionary<string, object?>
        {
            ["errorCode"] = refusal.Code,
            ["errorType"] = "Forbidden",
            ["title"] = refusal.Description,
            ["detail"] = refusal.Description,
        })
        {
            StatusCode = StatusCodes.Status403Forbidden,
        };

        return Task.CompletedTask;
    }

    /// <summary>The decision on its own, so it can be tested without a server.</summary>
    public static MiniErp.Application.Common.Results.Error? Decide(
        IConfiguration configuration,
        string? providedToken)
    {
        if (!configuration.GetValue<bool>(SetupImportGuard.AllowSetting))
        {
            return SetupImportErrors.Disabled();
        }

        if (SetupTokenPolicy.IsProduction(configuration))
        {
            return SetupImportErrors.DisabledOnHosted();
        }

        var expected = SetupTokenPolicy.ExpectedToken(configuration);
        if (!string.IsNullOrWhiteSpace(expected) && !TokenMatches(expected, providedToken))
        {
            return SetupImportErrors.InvalidToken();
        }

        return null;
    }

    private static bool TokenMatches(string expected, string? provided)
    {
        var a = SHA256.HashData(Encoding.UTF8.GetBytes(expected));
        var b = SHA256.HashData(Encoding.UTF8.GetBytes(provided ?? string.Empty));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }
}
