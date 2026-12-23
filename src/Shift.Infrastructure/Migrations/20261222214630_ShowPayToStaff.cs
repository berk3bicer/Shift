using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ShowPayToStaff : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "ShowPayToStaff",
                table: "OvertimeSettings",
                type: "boolean",
                nullable: false,
                defaultValue: true); // mevcut işletmelerde de açık başlar
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ShowPayToStaff",
                table: "OvertimeSettings");
        }
    }
}
