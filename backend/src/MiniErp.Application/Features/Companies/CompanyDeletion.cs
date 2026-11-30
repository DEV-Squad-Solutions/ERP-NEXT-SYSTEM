using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.Companies;

public sealed record CompanyDeletionTableCount(string Table, int Rows);

public sealed record CompanyDeletionUser(
    Guid UserId,
    string UserName,
    int OtherCompanies,
    bool BecomesWithoutCompany);

public sealed record CompanyDeletionPreviewResponse(
    int CompanyId,
    string CompanyName,
    bool DeletionEnabled,
    bool IsCurrentCompany,
    bool IsLastCompany,
    int TotalRows,
    IReadOnlyList<CompanyDeletionTableCount> Tables,
    IReadOnlyList<CompanyDeletionUser> Users,
    string Warning);

public sealed record DeleteCompanyRequest(string ConfirmName);

public interface ICompanyDeletionService
{
    Task<Result<CompanyDeletionPreviewResponse>> PreviewAsync(
        int companyId,
        CancellationToken cancellationToken = default);

    /// <summary>Permanently removes the company and everything it owns. Irreversible.</summary>
    Task<Result<CompanyDeletionPreviewResponse>> DeleteAsync(
        int companyId,
        DeleteCompanyRequest request,
        CancellationToken cancellationToken = default);
}
