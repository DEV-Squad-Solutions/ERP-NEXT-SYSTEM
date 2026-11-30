using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MiniErp.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class FixBackupModeDefaults : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // AddBackupMode created the columns with 0, which is not a BackupMode value (NativeSql = 1).
            migrationBuilder.Sql("UPDATE [BackupSettings] SET [Mode] = 1 WHERE [Mode] = 0");
            migrationBuilder.Sql("UPDATE [BackupRecords] SET [Kind] = 1 WHERE [Kind] = 0");

        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
