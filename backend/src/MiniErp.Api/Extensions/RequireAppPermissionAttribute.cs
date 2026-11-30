using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using MiniErp.Application.Features.UserPermissions;

namespace MiniErp.Api.Extensions;

/// <summary>Allows Admins, and users an Admin granted the named permission. Checked against the database on every call, so revoking takes effect at once.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequireAppPermissionAttribute(string permission) : Attribute, IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        if (context.HttpContext.User.Identity?.IsAuthenticated != true) { context.Result = new UnauthorizedResult(); return; }
        var svc = context.HttpContext.RequestServices.GetRequiredService<IUserPermissionService>();
        if (!await svc.CurrentUserHasAsync(permission, context.HttpContext.RequestAborted)) context.Result = new ForbidResult();
    }
}
