using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Features.UserPermissions;

/// <summary>Extra per-user permissions an Admin can grant. Admins always have all of them.</summary>
public static class AppPermissions
{
    public const string InvoicePriceEdit = "invoices.price-edit";
    public const string ClaimType = "erp:permission";
    public static readonly IReadOnlyList<string> All = [InvoicePriceEdit];
}

public sealed record UserPermissionsResponse(Guid UserId, IReadOnlyList<string> Permissions);
public sealed record UserPermissionsRequest(IReadOnlyList<string>? Permissions);
public sealed record PermissionDefinition(string Key, string LabelAr);

public interface IUserPermissionService : IScopedService
{
    IReadOnlyList<PermissionDefinition> Definitions();
    Task<Result<UserPermissionsResponse>> GetMineAsync(CancellationToken ct = default);
    Task<Result<UserPermissionsResponse>> GetForUserAsync(Guid userId, CancellationToken ct = default);
    Task<Result<UserPermissionsResponse>> SetForUserAsync(Guid userId, UserPermissionsRequest request, CancellationToken ct = default);
    /// <summary>True for an Admin, or a user holding the permission.</summary>
    Task<bool> CurrentUserHasAsync(string permission, CancellationToken ct = default);
}
