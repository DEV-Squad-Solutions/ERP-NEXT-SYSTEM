using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using MiniErp.Api.Errors;
using MiniErp.Application.Common.Abstractions;
using MiniErp.Application.Features.Authentication;

namespace MiniErp.Api.Extensions;

/// <summary>
/// Requires a valid step-up confirmation token (header X-Step-Up-Confirmation) bound to
/// this action and, when the route carries an integer id, to that id. Refused requests get
/// 403 Security.StepUpRequired so the UI can ask for the admin credentials.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class RequireStepUpAttribute(string action) : Attribute, IAsyncActionFilter
{
    public const string HeaderName = "X-Step-Up-Confirmation";

    public Task OnActionExecutionAsync(
        ActionExecutingContext context,
        ActionExecutionDelegate next)
    {
        var values = context.RouteData.Values;
        var targetId = values.TryGetValue("id", out var routeId) || values.TryGetValue("userId", out routeId)
            ? routeId?.ToString()
            : null;

        var stepUp = context.HttpContext.RequestServices
            .GetRequiredService<IStepUpConfirmationService>();
        var token = context.HttpContext.Request.Headers[HeaderName].FirstOrDefault();
        if (stepUp.Validate(token, action, targetId))
        {
            return next();
        }

        var response = ApiErrorResponseFactory.FromErrors(
            context.HttpContext,
            [StepUpErrors.StepUpRequired()]);
        context.Result = ApiErrorResponseFactory.ToObjectResult(response);
        return Task.CompletedTask;
    }
}
