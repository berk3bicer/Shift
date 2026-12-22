using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class HolidayPremiumAndOneOpenClock : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "HolidayPremium",
                table: "OvertimeRecords",
                type: "numeric(12,2)",
                precision: 12,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_TimeClocks_OneOpenPerUser",
                table: "TimeClocks",
                column: "UserId",
                unique: true,
                filter: "\"CheckOutTime\" IS NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_TimeClocks_OneOpenPerUser",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "HolidayPremium",
                table: "OvertimeRecords");
        }
    }
}
