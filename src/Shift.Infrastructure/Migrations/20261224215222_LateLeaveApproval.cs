using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class LateLeaveApproval : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "LateLeaveApproved",
                table: "TimeClocks",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "LateLeaveFrom",
                table: "TimeClocks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LateLeaveNote",
                table: "TimeClocks",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LateLeaveGraceMinutes",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 15); // mevcut işletmelerde de açık başlar

            migrationBuilder.AddColumn<bool>(
                name: "RequireLateLeaveApproval",
                table: "OvertimeSettings",
                type: "boolean",
                nullable: false,
                defaultValue: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LateLeaveApproved",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "LateLeaveFrom",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "LateLeaveNote",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "LateLeaveGraceMinutes",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "RequireLateLeaveApproval",
                table: "OvertimeSettings");
        }
    }
}
