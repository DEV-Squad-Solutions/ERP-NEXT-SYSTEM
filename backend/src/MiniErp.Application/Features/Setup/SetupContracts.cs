using MiniErp.Application.Features.Companies;

namespace MiniErp.Application.Features.Setup;

/// <summary>
/// What the install screen needs to start. <paramref name="SetupToken"/> is the
/// token this server generated for itself, so the operator can see and copy it;
/// it is null when the token comes from configuration or the install is done.
/// </summary>
public sealed record SetupStatusResponse(
    bool RequiresSetup,
    bool TokenRequired,
    string? SetupToken = null);

public sealed record SetupAdminRequest(
    string UserName,
    string Email,
    string FirstName,
    string LastName,
    string? PhoneNumber,
    string Password);

public sealed record SetupInitializeRequest(
    SetupAdminRequest Admin,
    CompanyRequest Company,
    string? SetupToken);

public sealed record SetupInitializeResponse(
    string UserName,
    int CompanyId,
    string CompanyName);
