using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.Setup;

public interface ISetupService : IScopedService
{
    Task<Result<SetupStatusResponse>> GetStatusAsync(
        CancellationToken cancellationToken = default);

    Task<Result<SetupInitializeResponse>> InitializeAsync(
        SetupInitializeRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// First-run import: takes the data from a backup file into an empty
    /// installation.
    ///
    /// Refused unless the installation allows it (Setup:AllowFirstRunImport),
    /// it is not a hosted/live deployment, the target database holds no
    /// business rows at all, and the setup token matches. See ISetupImportGuard.
    /// </summary>
    Task<Result<SetupImportResponse>> ImportFromBackupAsync(
        string encryptedPath,
        byte[] key,
        string? setupToken = null,
        CancellationToken cancellationToken = default);
}
