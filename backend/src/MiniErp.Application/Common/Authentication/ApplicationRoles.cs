namespace MiniErp.Application.Common.Authentication;

public static class ApplicationRoles
{
    public const string Admin = "Admin";

    public const string User = "User";

    public const string Accountant = "Accountant";

    public const string Cashier = "Cashier";

    /// <summary>Extra privilege on top of Admin (a SuperAdmin always also holds Admin). Only needed for destructive operations such as restoring a backup.</summary>
    public const string SuperAdmin = "SuperAdmin";

    public const string Authenticated =
        Admin + "," + User + "," + Accountant + "," + Cashier;

    public const string AdminOrAccountant =
        Admin + "," + Accountant;

    public const string AdminUserOrAccountant =
        Admin + "," + User + "," + Accountant;

    public static readonly IReadOnlyList<string> All =
    [Admin, User, Accountant, Cashier, SuperAdmin];
}
