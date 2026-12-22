using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class LaborCheckFlexibility : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "DisabledLaborRules",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "LaborCheckMode",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "LaborToleranceMinutes",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 30);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DisabledLaborRules",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "LaborCheckMode",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "LaborToleranceMinutes",
                table: "OvertimeSettings");
        }
    }
}
