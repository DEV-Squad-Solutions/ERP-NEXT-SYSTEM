using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

namespace MiniErp.Tests.Invoices;

public sealed partial class InvoiceServiceTests
{
    [Fact]
    public async Task LogicalBackup_TableDiscoveryFindsTheApplicationTablesWithColumns()
    {
        await using var db = await InvoiceTestDatabase.CreateAsync();
        var found = MiniErp.Infrastructure.Services.Backups.LogicalBackupEngine.DiscoverTables(db.Context);
        var tables = found.Count; var columns = found.Sum(t => t.Columns.Count);
        Assert.Contains(found, t => t.Name == "Invoices" && t.Columns.Contains("Total"));
        Assert.Contains(found, t => t.Name == "InvoiceLines");
        Assert.Contains(found, t => t.Name == "JournalEntries");
        Assert.True(tables > 50, $"tables={tables}");
        Assert.True(columns > 500, $"columns={columns}");
    }
}
