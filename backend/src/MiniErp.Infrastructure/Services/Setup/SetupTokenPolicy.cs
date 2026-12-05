using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;

namespace MiniErp.Infrastructure.Services.Setup;

/// <summary>
/// Decides which token first-run setup needs. A configured Setup:Token always
/// wins. With no configured token the server generates one and keeps it in a
/// file next to the app (Setup:TokenFile overrides the path), so the install
/// screen can show the operator the token instead of asking them to invent or
/// find one, and the same token keeps working after a restart.
/// </summary>
public static class SetupTokenPolicy
{
    private static readonly object Sync = new();
    private static string? generated;

    /// <summary>Where the generated token lives when the operator configured no token.</summary>
    public static string TokenFilePath(IConfiguration configuration) =>
        configuration["Setup:TokenFile"] is { Length: > 0 } configured
            ? configured
            : Path.Combine(AppContext.BaseDirectory, "App_Data", "setup-token");

    public static bool IsProduction(IConfiguration configuration)
    {
        var environment = configuration["ASPNETCORE_ENVIRONMENT"] ??
            configuration["DOTNET_ENVIRONMENT"];
        return string.Equals(
            environment,
            "Production",
            StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>True when no token was configured and the server keeps its own.</summary>
    public static bool UsesGeneratedToken(IConfiguration configuration) =>
        string.IsNullOrWhiteSpace(configuration["Setup:Token"]);

    public static string? ExpectedToken(IConfiguration configuration)
    {
        var configured = configuration["Setup:Token"];
        if (!string.IsNullOrWhiteSpace(configured))
        {
            return configured;
        }

        return ReadOrCreateGeneratedToken(configuration);
    }

    /// <summary>
    /// The token the install screen may display: only one the server generated
    /// itself. A configured token is never handed out, because it may be reused
    /// by other parts of the deployment.
    /// </summary>
    public static string? DisplayableToken(IConfiguration configuration) =>
        UsesGeneratedToken(configuration) ? ReadOrCreateGeneratedToken(configuration) : null;

    private static string ReadOrCreateGeneratedToken(IConfiguration configuration)
    {
        if (generated is { Length: > 0 }) return generated;

        lock (Sync)
        {
            if (generated is { Length: > 0 }) return generated;

            var path = TokenFilePath(configuration);
            try
            {
                if (File.Exists(path))
                {
                    var saved = File.ReadAllText(path).Trim();
                    if (saved.Length >= 16)
                    {
                        generated = saved;
                        return generated;
                    }
                }

                var fresh = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
                var directory = Path.GetDirectoryName(path);
                if (!string.IsNullOrEmpty(directory)) Directory.CreateDirectory(directory);
                File.WriteAllText(path, fresh);
                generated = fresh;
                return generated;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // Read-only or locked install: keep a token for this process so the
                // gate stays closed, and let the install screen say it cannot show one.
                generated = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
                return generated;
            }
        }
    }
}
