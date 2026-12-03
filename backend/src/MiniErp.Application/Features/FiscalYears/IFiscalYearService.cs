using MiniErp.Application.Common.Models;
using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.FiscalYears;

public interface IFiscalYearService
{
    Task<Result<PagedResponse<FiscalYearResponse>>> GetAllAsync(
        PaginationRequest pagination,
        FiscalYearFilterRequest? filters = null,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<FiscalYearSelectResponse>>> GetSelectAsync(
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> GetCurrentAsync(
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> GetByIdAsync(
        int id,
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> SetCurrentAsync(
        int id,
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> AddAsync(
        FiscalYearRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> UpdateAsync(
        int id,
        FiscalYearUpdateRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> CloseAsync(
        int id,
        CancellationToken cancellationToken = default);

    Task<Result<FiscalYearResponse>> ReopenAsync(
        int id,
        CancellationToken cancellationToken = default);

    Task<Result> DeleteAsync(
        int id,
        CancellationToken cancellationToken = default);

    /// <summary>Pre-delete review: what the year holds and whether hiding it is allowed.</summary>
    Task<Result<FiscalYearDeleteReviewResponse>> GetDeleteReviewAsync(
        int id,
        CancellationToken cancellationToken = default);

    /// <summary>Years hidden by delete. Delete is soft: every journal and statement stays in the database.</summary>
    Task<Result<IReadOnlyList<FiscalYearResponse>>> GetDeletedAsync(
        CancellationToken cancellationToken = default);

    /// <summary>Brings back a soft-deleted year with all its data, exactly as it was.</summary>
    Task<Result<FiscalYearResponse>> RestoreAsync(
        int id,
        CancellationToken cancellationToken = default);
}
