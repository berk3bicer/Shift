using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddFlexibilityRules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "HourlyRateOverride",
                table: "Users",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CorrectedAt",
                table: "TimeClocks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "CorrectedByUserId",
                table: "TimeClocks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CorrectionNote",
                table: "TimeClocks",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "OriginalCheckInTime",
                table: "TimeClocks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "OriginalCheckOutTime",
                table: "TimeClocks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "AutoBreakAfterHours",
                table: "OvertimeSettings",
                type: "numeric(5,2)",
                precision: 5,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<int>(
                name: "AutoBreakMinutes",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 30);

            migrationBuilder.AddColumn<int>(
                name: "ClockRoundingMinutes",
                table: "OvertimeSettings",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "PremiumOnlyAffectedHours",
                table: "OvertimeSettings",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "RequireOvertimeApproval",
                table: "OvertimeSettings",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "OvertimeApprovals",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    WeekStart = table.Column<DateOnly>(type: "date", nullable: false),
                    ApprovedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ApprovedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OvertimeApprovals", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_OvertimeApprovals_TenantId_UserId_WeekStart",
                table: "OvertimeApprovals",
                columns: new[] { "TenantId", "UserId", "WeekStart" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "OvertimeApprovals");

            migrationBuilder.DropColumn(
                name: "HourlyRateOverride",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "CorrectedAt",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CorrectedByUserId",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CorrectionNote",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "OriginalCheckInTime",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "OriginalCheckOutTime",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "AutoBreakAfterHours",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "AutoBreakMinutes",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "ClockRoundingMinutes",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "PremiumOnlyAffectedHours",
                table: "OvertimeSettings");

            migrationBuilder.DropColumn(
                name: "RequireOvertimeApproval",
                table: "OvertimeSettings");
        }
    }
}
