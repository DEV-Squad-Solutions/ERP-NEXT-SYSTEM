namespace MiniErp.Infrastructure.Services.Companies;

/// <summary>Configuration section "CompanyDeletion". Deleting a company is off until an operator turns it on.</summary>
public sealed class CompanyDeletionOptions
{
    public const string SectionName = "CompanyDeletion";

    public bool Enabled { get; set; }
}
