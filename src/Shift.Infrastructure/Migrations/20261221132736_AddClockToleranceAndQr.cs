using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddClockToleranceAndQr : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ApprovedAt",
                table: "TimeClocks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ApprovedByUserId",
                table: "TimeClocks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "EarlyLeaveApproved",
                table: "TimeClocks",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "LateApproved",
                table: "TimeClocks",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "ShiftId",
                table: "TimeClocks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "EarlyLeaveGraceMinutes",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 5);

            migrationBuilder.AddColumn<int>(
                name: "LateGraceMinutes",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 5);

            migrationBuilder.AddColumn<bool>(
                name: "RequireQrClock",
                table: "OvertimeSettings",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ApprovedAt",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "ApprovedByUserId",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "EarlyLeaveApproved",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "LateApproved",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "ShiftId",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "EarlyLeaveGraceMinutes",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "LateGraceMinutes",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "RequireQrClock",
                table: "OvertimeSettings");
        }
    }
}
