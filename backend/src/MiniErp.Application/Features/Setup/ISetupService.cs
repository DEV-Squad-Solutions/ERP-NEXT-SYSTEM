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
    /// installation. Refuses when an admin already exists, so it can never
    /// overwrite a database that is in use.
    /// </summary>
    Task<Result<SetupImportResponse>> ImportFromBackupAsync(
        string encryptedPath,
        byte[] key,
        CancellationToken cancellationToken = default);
}
