using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.Authentication;

public interface IAuthenticationService
{
    Task<Result<LoginResponse>> LoginAsync(
        LoginRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<TokenResponse>> SelectCompanyAsync(
        SelectCompanyRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<CompanyAccessResponse>>> GetCompaniesAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<Result<TokenResponse>> SwitchCompanyAsync(
        Guid userId,
        int currentCompanyId,
        SwitchCompanyRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<TokenResponse>> RefreshAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken = default);

    Task<Result> LogoutAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken = default);

    Task<Result> ChangePasswordAsync(
        Guid userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>Admin action: emails the user a password reset link. No password is ever shown to the admin.</summary>
    Task<Result> AdminSendPasswordResetLinkAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default);

    Task<Result> ForgotPasswordAsync(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken = default);

    Task<Result> ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken = default);
}
