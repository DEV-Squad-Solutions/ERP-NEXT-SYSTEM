using System.Globalization;
using static MiniErp.Application.Features.Authentication.AuthenticationErrors;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Authentication;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.Authentication;
using MiniErp.Infrastructure.Persistence;
using MiniErp.Infrastructure.Services.AuditLogs;

namespace MiniErp.Infrastructure.Identity;

public sealed class AuthenticationService(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    ApplicationDbContext dbContext,
    IOptions<JwtOptions> jwtOptions,
    TimeProvider timeProvider,
    IPasswordResetNotifier? passwordResetNotifier = null,
    Microsoft.AspNetCore.Http.IHttpContextAccessor? httpContextAccessor = null)
    : IAuthenticationService, IScopedService
{
    private readonly JwtOptions options = jwtOptions.Value;

    public async Task<Result<LoginResponse>> LoginAsync(
        LoginRequest request,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var user = await FindByUserNameOrEmailAsync(request.UserName);
        if (user is null)
        {
            return InvalidCredentials();
        }

        var signInResult = await signInManager.CheckPasswordSignInAsync(
            user,
            request.Password,
            lockoutOnFailure: true);
        if (!signInResult.Succeeded)
        {
            return InvalidCredentials();
        }

        var companies = await GetAllowedCompaniesAsync(user.Id, cancellationToken);
        if (companies.Count == 0)
        {
            return Result<LoginResponse>.Failure(NoCompanyAccess());
        }

        var roles = (await userManager.GetRolesAsync(user))
            .OrderBy(role => role)
            .ToArray();

        if (companies.Count > 1)
        {
            return Result<LoginResponse>.Success(new LoginResponse(
                UserId: user.Id,
                RequiresCompanySelection: true,
                SelectionToken: CreateCompanySelectionToken(user),
                AccessToken: null,
                RefreshToken: null,
                FullName: $"{user.FirstName} {user.LastName}".Trim(),
                Email: user.Email ?? string.Empty,
                Roles: roles,
                Companies: companies));
        }

        var tokenResult = await CreateTokenPairAsync(
            user,
            companies[0].Id,
            cancellationToken);
        if (tokenResult.IsFailure)
        {
            return Result<LoginResponse>.Failure(tokenResult.Error);
        }

        return Result<LoginResponse>.Success(new LoginResponse(
            UserId: user.Id,
            RequiresCompanySelection: false,
            SelectionToken: null,
            AccessToken: tokenResult.Value.AccessToken,
            RefreshToken: tokenResult.Value.RefreshToken,
            FullName: $"{user.FirstName} {user.LastName}".Trim(),
            Email: user.Email ?? string.Empty,
            Roles: roles,
            Companies: companies));
    }

    public async Task<Result<TokenResponse>> SelectCompanyAsync(
        SelectCompanyRequest request,
        CancellationToken cancellationToken = default)
    {
        var selectionResult = ValidateCompanySelectionToken(
            request.SelectionToken);
        if (selectionResult.IsFailure)
        {
            return Result<TokenResponse>.Failure(selectionResult.Error);
        }

        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(
            selectionResult.Value.UserId.ToString());
        if (user is null ||
            !string.Equals(
                user.SecurityStamp,
                selectionResult.Value.SecurityStamp,
                StringComparison.Ordinal) ||
            !await signInManager.CanSignInAsync(user) ||
            await userManager.IsLockedOutAsync(user))
        {
            return InvalidCompanySelectionToken();
        }

        var hasCompanyAccess = await dbContext.UserCompanies
            .AsNoTracking()
            .AnyAsync(
                userCompany =>
                    userCompany.UserId == user.Id &&
                    userCompany.CompanyId == request.CompanyId &&
                    userCompany.Company.IsActive,
                cancellationToken);
        if (!hasCompanyAccess)
        {
            return Result<TokenResponse>.Failure(CompanyAccessDenied());
        }

        return await CreateTokenPairAsync(
            user,
            request.CompanyId,
            cancellationToken);
    }

    public async Task<Result<IReadOnlyList<CompanyAccessResponse>>>
        GetCompaniesAsync(
            Guid userId,
            CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return Result<IReadOnlyList<CompanyAccessResponse>>.Failure(
                InvalidUserContext());
        }

        var companies = await GetAllowedCompaniesAsync(
            userId,
            cancellationToken);

        return companies.Count == 0
            ? Result<IReadOnlyList<CompanyAccessResponse>>.Failure(
                NoCompanyAccess())
            : Result<IReadOnlyList<CompanyAccessResponse>>.Success(companies);
    }

    public async Task<Result<TokenResponse>> SwitchCompanyAsync(
        Guid userId,
        int currentCompanyId,
        SwitchCompanyRequest request,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty || currentCompanyId <= 0)
        {
            return Result<TokenResponse>.Failure(InvalidUserContext());
        }

        var tokenHash = HashRefreshToken(request.RefreshToken);
        var storedToken = await dbContext.RefreshTokens
            .Include(token => token.User)
            .SingleOrDefaultAsync(
                token => token.TokenHash == tokenHash,
                cancellationToken);

        var now = timeProvider.GetUtcNow();
        if (storedToken is null ||
            storedToken.UserId != userId ||
            storedToken.CompanyId != currentCompanyId ||
            storedToken.RevokedAtUtc is not null ||
            storedToken.ExpiresAtUtc <= now ||
            string.IsNullOrEmpty(storedToken.SecurityStampSnapshot) ||
            !string.Equals(
                storedToken.SecurityStampSnapshot,
                storedToken.User.SecurityStamp,
                StringComparison.Ordinal) ||
            !await signInManager.CanSignInAsync(storedToken.User) ||
            await userManager.IsLockedOutAsync(storedToken.User))
        {
            return InvalidRefreshToken();
        }

        var hasCompanyAccess = await dbContext.UserCompanies
            .AsNoTracking()
            .AnyAsync(
                userCompany =>
                    userCompany.UserId == userId &&
                    userCompany.CompanyId == request.CompanyId &&
                    userCompany.Company.IsActive,
                cancellationToken);
        if (!hasCompanyAccess)
        {
            return Result<TokenResponse>.Failure(CompanyAccessDenied());
        }

        storedToken.RevokedAtUtc = now;

        try
        {
            return await CreateTokenPairAsync(
                storedToken.User,
                request.CompanyId,
                cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return InvalidRefreshToken();
        }
    }

    public async Task<Result<TokenResponse>> RefreshAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken = default)
    {
        var tokenHash = HashRefreshToken(request.RefreshToken);
        var storedToken = await dbContext.RefreshTokens
            .Include(token => token.User)
            .SingleOrDefaultAsync(
                token => token.TokenHash == tokenHash,
                cancellationToken);

        var now = timeProvider.GetUtcNow();
        if (storedToken is null ||
            storedToken.CompanyId is not int companyId ||
            storedToken.RevokedAtUtc is not null ||
            storedToken.ExpiresAtUtc <= now ||
            string.IsNullOrEmpty(storedToken.SecurityStampSnapshot) ||
            !string.Equals(
                storedToken.SecurityStampSnapshot,
                storedToken.User.SecurityStamp,
                StringComparison.Ordinal))
        {
            return InvalidRefreshToken();
        }

        if (!await signInManager.CanSignInAsync(storedToken.User) ||
            await userManager.IsLockedOutAsync(storedToken.User))
        {
            return InvalidRefreshToken();
        }

        var stillHasAccess = await dbContext.UserCompanies
            .AsNoTracking()
            .AnyAsync(
                userCompany =>
                    userCompany.UserId == storedToken.UserId &&
                    userCompany.CompanyId == companyId,
                cancellationToken);
        if (!stillHasAccess)
        {
            return InvalidRefreshToken();
        }

        storedToken.RevokedAtUtc = now;

        try
        {
            return await CreateTokenPairAsync(
                storedToken.User,
                companyId,
                cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return InvalidRefreshToken();
        }
    }

    public async Task<Result> LogoutAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken = default)
    {
        var tokenHash = HashRefreshToken(request.RefreshToken);
        var storedToken = await dbContext.RefreshTokens.SingleOrDefaultAsync(
            token => token.TokenHash == tokenHash,
            cancellationToken);

        if (storedToken is null || storedToken.RevokedAtUtc is not null)
        {
            return Result.Success();
        }

        storedToken.RevokedAtUtc = timeProvider.GetUtcNow();

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Success();
        }

        return Result.Success();
    }

    public async Task<Result> ChangePasswordAsync(
        Guid userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
        {
            return Result.Failure(InvalidUserContext());
        }

        if (!await userManager.CheckPasswordAsync(
                user,
                request.CurrentPassword))
        {
            return Result.Failure(CurrentPasswordIncorrect());
        }

        var changeResult = await userManager.ChangePasswordAsync(
            user,
            request.CurrentPassword,
            request.NewPassword);
        if (!changeResult.Succeeded)
        {
            return Result.Failure(PasswordRejected(
                changeResult.Errors.Select(error => error.Description)));
        }

        await RevokeActiveRefreshTokensAsync(user.Id, cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ForgotPasswordAsync(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await FindByEmailSafeAsync(request.Email);

        // The answer is always the same so the endpoint cannot be used to
        // find out which emails have an account.
        if (user is null ||
            string.IsNullOrWhiteSpace(user.Email) ||
            passwordResetNotifier is null ||
            !await signInManager.CanSignInAsync(user))
        {
            return Result.Success();
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        try
        {
            await passwordResetNotifier.SendAsync(
                user.Email,
                user.UserName ?? string.Empty,
                token,
                cancellationToken);
        }
        catch (Exception exception) when (
            exception is not OperationCanceledException)
        {
            // Delivery problems are logged by the notifier. The caller still
            // gets the same neutral answer.
        }

        return Result.Success();
    }

    public async Task<Result> AdminSendPasswordResetLinkAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default)
    {
        var user = await userManager.FindByIdAsync(targetUserId.ToString());
        if (user is null)
        {
            return Result.Failure(Error.NotFound(
                "Users.NotFound", "المستخدم غير موجود."));
        }

        if (string.IsNullOrWhiteSpace(user.Email) || passwordResetNotifier is null)
        {
            return Result.Failure(Error.Validation(
                "Users.NoEmail",
                "لا يوجد بريد إلكتروني لهذا المستخدم، أو خدمة البريد غير مفعلة."));
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        await passwordResetNotifier.SendAsync(
            user.Email, user.UserName ?? string.Empty, token, cancellationToken);

        // The old password and any open session stop working only once the user
        // sets a new one, but existing sessions are closed now so a stolen session
        // cannot outlive the reset request.
        await RevokeActiveRefreshTokensAsync(user.Id, cancellationToken);

        var (actorId, role, companyId, _) = AuditActor.ReadClaims(httpContextAccessor?.HttpContext);
        dbContext.AuditLogs.Add(new MiniErp.Domain.Entities.Auditing.AuditLog
        {
            CompanyId = companyId,
            OccurredOn = timeProvider.GetUtcNow().UtcDateTime,
            UserId = actorId,
            UserName = await AuditActor.ResolveNameAsync(dbContext, actorId, cancellationToken),
            Role = role,
            Action = "PasswordResetLinkSent",
            EntityType = "User",
            EntityId = user.Id.ToString(),
            Summary = $"إرسال رابط إعادة تعيين كلمة المرور للمستخدم {user.UserName}",
        });
        await dbContext.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await FindByEmailSafeAsync(request.Email);
        if (user is null)
        {
            return Result.Failure(InvalidPasswordResetToken());
        }

        var resetResult = await userManager.ResetPasswordAsync(
            user,
            request.Token,
            request.NewPassword);
        if (!resetResult.Succeeded)
        {
            var invalidToken = resetResult.Errors.Any(error =>
                error.Code == nameof(IdentityErrorDescriber.InvalidToken));
            return invalidToken
                ? Result.Failure(InvalidPasswordResetToken())
                : Result.Failure(PasswordRejected(
                    resetResult.Errors.Select(error => error.Description)));
        }

        await userManager.ResetAccessFailedCountAsync(user);
        await userManager.SetLockoutEndDateAsync(user, null);
        await RevokeActiveRefreshTokensAsync(user.Id, cancellationToken);
        return Result.Success();
    }

    private async Task<ApplicationUser?> FindByUserNameOrEmailAsync(
        string userNameOrEmail)
    {
        var value = userNameOrEmail.Trim();
        var user = await userManager.FindByNameAsync(value);
        if (user is not null || !value.Contains('@'))
        {
            return user;
        }

        return await FindByEmailSafeAsync(value);
    }

    private async Task<ApplicationUser?> FindByEmailSafeAsync(string email)
    {
        try
        {
            return await userManager.FindByEmailAsync(email.Trim());
        }
        catch (InvalidOperationException)
        {
            // Two accounts share this email. It cannot identify one user.
            return null;
        }
    }

    private async Task RevokeActiveRefreshTokensAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        var tokens = await dbContext.RefreshTokens
            .Where(token => token.UserId == userId &&
                token.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var token in tokens)
        {
            token.RevokedAtUtc = now;
        }

        if (tokens.Count > 0)
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task<Result<TokenResponse>> CreateTokenPairAsync(
        ApplicationUser user,
        int companyId,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(user.SecurityStamp))
        {
            return Result<TokenResponse>.Failure(InvalidUserContext());
        }

        var accessToken = await CreateAccessTokenAsync(user, companyId);
        var rawRefreshToken = CreateRefreshToken();
        var now = timeProvider.GetUtcNow();

        dbContext.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            CompanyId = companyId,
            TokenHash = HashRefreshToken(rawRefreshToken),
            CreatedAtUtc = now,
            SecurityStampSnapshot = user.SecurityStamp,
            ExpiresAtUtc = now.AddDays(
                options.RefreshToken.ExpirationDays)
        });

        await dbContext.SaveChangesAsync(cancellationToken);

        return Result<TokenResponse>.Success(
            new TokenResponse(
                UserId: user.Id,
                AccessToken: accessToken,
                RefreshToken: rawRefreshToken));
    }

    private async Task<string> CreateAccessTokenAsync(
        ApplicationUser user,
        int companyId)
    {
        var now = timeProvider.GetUtcNow();
        var roles = await userManager.GetRolesAsync(user);
        var claims = CreateStandardClaims(user, now);

        claims.Add(new Claim(
            CustomClaimTypes.TokenUse,
            CustomClaimTypes.AccessTokenUse));
        claims.Add(new Claim(
            CustomClaimTypes.CompanyId,
            companyId.ToString(CultureInfo.InvariantCulture)));
        claims.Add(new Claim(
            CustomClaimTypes.SecurityStamp,
            user.SecurityStamp ?? string.Empty));
        claims.AddRange(roles.Select(role => new Claim("role", role)));

        return WriteToken(
            claims,
            options.AccessToken.Audience,
            now,
            now.AddMinutes(options.AccessToken.ExpirationMinutes));
    }

    private string CreateCompanySelectionToken(ApplicationUser user)
    {
        var now = timeProvider.GetUtcNow();
        var claims = CreateStandardClaims(user, now);
        claims.Add(new Claim(
            CustomClaimTypes.TokenUse,
            CustomClaimTypes.CompanySelectionTokenUse));
        claims.Add(new Claim(
            CustomClaimTypes.SecurityStamp,
            user.SecurityStamp ?? string.Empty));

        return WriteToken(
            claims,
            options.CompanySelectionToken.Audience,
            now,
            now.AddMinutes(
                options.CompanySelectionToken.ExpirationMinutes));
    }

    private Result<CompanySelectionTokenData> ValidateCompanySelectionToken(
        string selectionToken)
    {
        try
        {
            var tokenHandler = new JwtSecurityTokenHandler
            {
                MapInboundClaims = false
            };
            var principal = tokenHandler.ValidateToken(
                selectionToken,
                CreateTokenValidationParameters(
                    options.CompanySelectionToken.Audience),
                out var validatedToken);

            if (validatedToken is not JwtSecurityToken jwtToken ||
                !string.Equals(
                    jwtToken.Header.Alg,
                    SecurityAlgorithms.HmacSha256,
                    StringComparison.Ordinal) ||
                !string.Equals(
                    principal.FindFirst(CustomClaimTypes.TokenUse)?.Value,
                    CustomClaimTypes.CompanySelectionTokenUse,
                    StringComparison.Ordinal) ||
                !Guid.TryParse(
                    principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value,
                    out var userId) ||
                userId == Guid.Empty)
            {
                return InvalidCompanySelectionTokenData();
            }

            var securityStamp = principal
                .FindFirst(CustomClaimTypes.SecurityStamp)?
                .Value;
            return string.IsNullOrEmpty(securityStamp)
                ? InvalidCompanySelectionTokenData()
                : Result<CompanySelectionTokenData>.Success(
                    new CompanySelectionTokenData(userId, securityStamp));
        }
        catch (Exception exception) when (
            exception is SecurityTokenException or ArgumentException)
        {
            return InvalidCompanySelectionTokenData();
        }
    }

    private List<Claim> CreateStandardClaims(
        ApplicationUser user,
        DateTimeOffset now)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new(
                JwtRegisteredClaimNames.Iat,
                EpochTime.GetIntDate(now.UtcDateTime).ToString(
                    CultureInfo.InvariantCulture),
                ClaimValueTypes.Integer64)
        };

        if (!string.IsNullOrWhiteSpace(user.Email))
        {
            claims.Add(new Claim(JwtRegisteredClaimNames.Email, user.Email));
        }

        if (!string.IsNullOrWhiteSpace(user.UserName))
        {
            claims.Add(new Claim(
                JwtRegisteredClaimNames.UniqueName,
                user.UserName));
        }

        return claims;
    }

    private string WriteToken(
        IEnumerable<Claim> claims,
        string audience,
        DateTimeOffset notBefore,
        DateTimeOffset expires)
    {
        var key = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(options.SigningKey));
        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: audience,
            claims: claims,
            notBefore: notBefore.UtcDateTime,
            expires: expires.UtcDateTime,
            signingCredentials: new SigningCredentials(
                key,
                SecurityAlgorithms.HmacSha256));

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private TokenValidationParameters CreateTokenValidationParameters(
        string audience) =>
        new()
        {
            ValidateIssuer = true,
            ValidIssuer = options.Issuer,
            ValidateAudience = true,
            ValidAudience = audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(options.SigningKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(options.ClockSkewSeconds),
            NameClaimType = JwtRegisteredClaimNames.UniqueName,
            RoleClaimType = "role"
        };

    private Task<List<CompanyAccessResponse>> GetAllowedCompaniesAsync(
        Guid userId,
        CancellationToken cancellationToken) =>
        dbContext.UserCompanies
            .AsNoTracking()
            .Where(userCompany => userCompany.UserId == userId &&
                userCompany.Company.IsActive)
            .OrderBy(userCompany => userCompany.Company.Name)
            .ThenBy(userCompany => userCompany.CompanyId)
            .Select(userCompany => new CompanyAccessResponse(
                userCompany.CompanyId,
                userCompany.Company.Name))
            .ToListAsync(cancellationToken);

    private static string CreateRefreshToken() =>
        Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(64));

    private static string HashRefreshToken(string refreshToken) =>
        Convert.ToHexString(
            SHA256.HashData(Encoding.UTF8.GetBytes(refreshToken)));

    private static Result<LoginResponse> InvalidCredentials() =>
        Result<LoginResponse>.Failure(InvalidCredentialsError());

    private static Result<TokenResponse> InvalidRefreshToken() =>
        Result<TokenResponse>.Failure(InvalidRefreshTokenError());

    private static Result<TokenResponse> InvalidCompanySelectionToken() =>
        Result<TokenResponse>.Failure(InvalidCompanySelectionTokenError());

    private static Result<CompanySelectionTokenData>
        InvalidCompanySelectionTokenData() =>
        Result<CompanySelectionTokenData>.Failure(
            InvalidCompanySelectionTokenError());

    private sealed record CompanySelectionTokenData(
        Guid UserId,
        string SecurityStamp);
}
