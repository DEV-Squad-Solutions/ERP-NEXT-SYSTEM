using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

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

    public const string GeneratedSource = "generated";
    public const string ConfiguredSource = "configured";

    /// <summary>
    /// Where the operator can find the token. Never the token itself: the status
    /// endpoint is anonymous, so returning the value would hand the gate away.
    /// </summary>
    public static string TokenSource(IConfiguration configuration) =>
        UsesGeneratedToken(configuration) ? GeneratedSource : ConfiguredSource;

    /// <summary>
    /// Writes the token for this server if it does not exist yet, and tells the
    /// local operator where it is. The value itself goes to the console only on
    /// the run that creates it; after that the file is the place to read it.
    /// </summary>
    public static void EnsureGeneratedToken(IConfiguration configuration, ILogger logger)
    {
        if (!UsesGeneratedToken(configuration)) return;

        var path = TokenFilePath(configuration);
        var existed = File.Exists(path);
        var token = ReadOrCreateGeneratedToken(configuration);

        if (existed)
        {
            logger.LogInformation("First-run setup token is read from {Path}.", path);
            return;
        }

        logger.LogWarning(
            "First-run setup token: {SetupToken}. It is stored in {Path} and stays the same after a restart. Delete that file once the system is set up.",
            token,
            path);
    }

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
