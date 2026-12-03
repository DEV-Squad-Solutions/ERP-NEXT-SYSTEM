using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Authentication;

namespace MiniErp.Infrastructure.Identity;

/// <summary>
/// Issues and validates step-up confirmation tokens. The signed-in admin re-enters their
/// credentials; the token is a signed JWT (audience "step-up", 5 minutes) bound to the
/// user, one action and one target id. Nothing is persisted and passwords are never stored.
/// </summary>
public sealed class StepUpConfirmationService(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    ICurrentUserService currentUserService,
    IOptions<JwtOptions> jwtOptions,
    TimeProvider timeProvider)
    : IStepUpConfirmationService, IScopedService
{
    public const string Audience = "step-up";
    public const string ActionClaim = "step_up_action";
    public const string TargetClaim = "step_up_target";
    private const int TokenLifetimeMinutes = 5;
    private const int ActionMaxLength = 100;

    private readonly JwtOptions options = jwtOptions.Value;

    public async Task<Result<StepUpConfirmResponse>> ConfirmAsync(
        StepUpConfirmRequest request,
        CancellationToken cancellationToken = default)
    {
        var userIdResult = currentUserService.GetUserId();
        if (userIdResult.IsFailure)
        {
            return Result<StepUpConfirmResponse>.Failure(userIdResult.Errors);
        }

        if (string.IsNullOrWhiteSpace(request.Action) ||
            request.Action.Length > ActionMaxLength)
        {
            return Result<StepUpConfirmResponse>.Failure(
                StepUpErrors.InvalidAction());
        }

        var currentUser = await userManager.FindByIdAsync(
            userIdResult.Value.ToString());
        if (currentUser is null)
        {
            return Result<StepUpConfirmResponse>.Failure(
                AuthenticationErrors.InvalidUserContext());
        }

        // The re-entered credentials must belong to the signed-in user.
        var supplied = request.UserName?.Trim() ?? string.Empty;
        var matchesUser =
            string.Equals(currentUser.UserName, supplied, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(currentUser.Email, supplied, StringComparison.OrdinalIgnoreCase);
        if (!matchesUser)
        {
            return Result<StepUpConfirmResponse>.Failure(
                AuthenticationErrors.InvalidCredentialsError());
        }

        var signInResult = await signInManager.CheckPasswordSignInAsync(
            currentUser,
            request.Password ?? string.Empty,
            lockoutOnFailure: true);
        if (!signInResult.Succeeded)
        {
            return Result<StepUpConfirmResponse>.Failure(
                AuthenticationErrors.InvalidCredentialsError());
        }

        if (!await userManager.IsInRoleAsync(currentUser, "Admin"))
        {
            return Result<StepUpConfirmResponse>.Failure(
                StepUpErrors.AdminRequired());
        }

        var now = timeProvider.GetUtcNow();
        var expires = now.AddMinutes(TokenLifetimeMinutes);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, currentUser.Id.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new(
                JwtRegisteredClaimNames.Iat,
                EpochTime.GetIntDate(now.UtcDateTime).ToString(
                    CultureInfo.InvariantCulture),
                ClaimValueTypes.Integer64),
            new(ActionClaim, request.Action),
            new(TargetClaim, request.TargetId?.ToString(CultureInfo.InvariantCulture) ?? string.Empty),
        };

        var key = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(options.SigningKey));
        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expires.UtcDateTime,
            signingCredentials: new SigningCredentials(
                key,
                SecurityAlgorithms.HmacSha256));

        return Result<StepUpConfirmResponse>.Success(
            new StepUpConfirmResponse(
                new JwtSecurityTokenHandler().WriteToken(token),
                expires));
    }

    public bool Validate(string? token, string action, int? targetId)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return false;
        }

        var userIdResult = currentUserService.GetUserId();
        if (userIdResult.IsFailure)
        {
            return false;
        }

        var parameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = options.Issuer,
            ValidateAudience = true,
            ValidAudience = Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(options.SigningKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(options.ClockSkewSeconds),
        };

        try
        {
            var principal = new JwtSecurityTokenHandler { MapInboundClaims = false }
                .ValidateToken(token, parameters, out _);

            var subject = principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            var tokenAction = principal.FindFirst(ActionClaim)?.Value;
            var tokenTarget = principal.FindFirst(TargetClaim)?.Value ?? string.Empty;
            var expectedTarget = targetId?.ToString(CultureInfo.InvariantCulture) ?? string.Empty;

            return subject == userIdResult.Value.ToString() &&
                   tokenAction == action &&
                   tokenTarget == expectedTarget;
        }
        catch (Exception)
        {
            return false;
        }
    }
}
