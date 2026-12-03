using MiniErp.Application.Common.Results;

namespace MiniErp.Application.Common.Abstractions;

/// <summary>
/// Step-up confirmation for dangerous actions: the signed-in admin re-enters their
/// username and password and gets a short-lived token bound to one action and target.
/// Nothing is stored; the token is a signed JWT with a 5-minute life.
/// </summary>
public interface IStepUpConfirmationService
{
    Task<Result<StepUpConfirmResponse>> ConfirmAsync(
        StepUpConfirmRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>True when the token is valid, unexpired, belongs to the current user, and matches the action and target.</summary>
    bool Validate(string? token, string action, string? targetId);
}

public sealed record StepUpConfirmRequest(
    string UserName,
    string Password,
    string Action,
    string? TargetId = null);

public sealed record StepUpConfirmResponse(
    string ConfirmationToken,
    DateTimeOffset ExpiresAtUtc);
