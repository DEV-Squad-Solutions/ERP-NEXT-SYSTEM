using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Common.Results;
using MiniErp.Application.Features.UserPermissions;
using MiniErp.Infrastructure.Identity;

namespace MiniErp.Infrastructure.Services.Users;

public sealed class UserPermissionService(UserManager<ApplicationUser> users, ICurrentUserService currentUser) : IUserPermissionService
{
    public IReadOnlyList<PermissionDefinition> Definitions() =>
        [new(AppPermissions.InvoicePriceEdit, "تعديل أسعار الأصناف في الفواتير")];

    private bool IsAdmin => currentUser.GetRoles().Contains("Admin", StringComparer.OrdinalIgnoreCase);

    private async Task<IReadOnlyList<string>> ReadAsync(ApplicationUser user) =>
        (await users.GetClaimsAsync(user)).Where(c => c.Type == AppPermissions.ClaimType).Select(c => c.Value)
            .Where(AppPermissions.All.Contains).Distinct().OrderBy(x => x).ToList();

    public async Task<Result<UserPermissionsResponse>> GetMineAsync(CancellationToken ct = default)
    {
        var id = currentUser.GetUserId();
        if (id.IsFailure) return Result<UserPermissionsResponse>.Failure(id.Error);
        if (IsAdmin) return Result<UserPermissionsResponse>.Success(new(id.Value, AppPermissions.All));
        return await GetForUserAsync(id.Value, ct);
    }

    public async Task<Result<UserPermissionsResponse>> GetForUserAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await users.FindByIdAsync(userId.ToString());
        return user is null
            ? Result<UserPermissionsResponse>.Failure(Error.NotFound("UserPermissions.UserNotFound", "المستخدم غير موجود."))
            : Result<UserPermissionsResponse>.Success(new(userId, await ReadAsync(user)));
    }

    public async Task<Result<UserPermissionsResponse>> SetForUserAsync(Guid userId, UserPermissionsRequest request, CancellationToken ct = default)
    {
        if (!IsAdmin) return Result<UserPermissionsResponse>.Failure(Error.Forbidden("UserPermissions.Forbidden", "تعديل الصلاحيات للمدير فقط."));
        var wanted = (request.Permissions ?? []).Distinct().ToList();
        if (wanted.Any(p => !AppPermissions.All.Contains(p)))
            return Result<UserPermissionsResponse>.Failure(Error.Validation("UserPermissions.Invalid", "صلاحية غير معروفة."));
        var user = await users.FindByIdAsync(userId.ToString());
        if (user is null) return Result<UserPermissionsResponse>.Failure(Error.NotFound("UserPermissions.UserNotFound", "المستخدم غير موجود."));
        var current = (await users.GetClaimsAsync(user)).Where(c => c.Type == AppPermissions.ClaimType).ToList();
        var remove = current.Where(c => !wanted.Contains(c.Value)).ToList();
        if (remove.Count > 0) await users.RemoveClaimsAsync(user, remove);
        var add = wanted.Where(w => current.All(c => c.Value != w)).Select(w => new Claim(AppPermissions.ClaimType, w)).ToList();
        if (add.Count > 0) await users.AddClaimsAsync(user, add);
        return Result<UserPermissionsResponse>.Success(new(userId, await ReadAsync(user)));
    }

    public async Task<bool> CurrentUserHasAsync(string permission, CancellationToken ct = default)
    {
        if (IsAdmin) return true;
        var id = currentUser.GetUserId();
        if (id.IsFailure) return false;
        var user = await users.FindByIdAsync(id.Value.ToString());
        return user is not null && (await ReadAsync(user)).Contains(permission);
    }
}
