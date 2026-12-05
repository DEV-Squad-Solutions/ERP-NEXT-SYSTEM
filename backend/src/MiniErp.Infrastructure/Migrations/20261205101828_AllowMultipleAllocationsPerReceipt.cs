using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MiniErp.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AllowMultipleAllocationsPerReceipt : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_InvoicePayments_CompanyId_CashVoucherId",
                table: "InvoicePayments");

            migrationBuilder.CreateIndex(
                name: "IX_InvoicePayments_CompanyId_CashVoucherId_InvoiceId",
                table: "InvoicePayments",
                columns: new[] { "CompanyId", "CashVoucherId", "InvoiceId" },
                unique: true,
                filter: "[IsDeleted] = 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_InvoicePayments_CompanyId_CashVoucherId_InvoiceId",
                table: "InvoicePayments");

            migrationBuilder.CreateIndex(
                name: "IX_InvoicePayments_CompanyId_CashVoucherId",
                table: "InvoicePayments",
                columns: new[] { "CompanyId", "CashVoucherId" },
                unique: true,
                filter: "[IsDeleted] = 0");
        }
    }
}
