using MiniErp.Application.Features.Companies;

namespace MiniErp.Application.Features.Setup;

/// <summary>
/// What the install screen needs to start. It deliberately carries no token
/// value: anyone who can reach the API can reach this endpoint, so handing the
/// token out here would defeat the gate it protects. <paramref name="TokenSource"/>
/// only says where the operator can find it ("generated" on this server, or
/// "configured" by the deployment).
/// </summary>
public sealed record SetupStatusResponse(
    bool RequiresSetup,
    bool TokenRequired,
    string? TokenSource = null);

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
