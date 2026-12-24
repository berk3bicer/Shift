using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ClockScreensAndRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_TimeClocks_OneOpenPerUser",
                table: "TimeClocks");

            migrationBuilder.AddColumn<bool>(
                name: "CheckInPending",
                table: "TimeClocks",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "CheckOutCodeUserId",
                table: "TimeClocks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CheckOutMethod",
                table: "TimeClocks",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "CheckOutPending",
                table: "TimeClocks",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "CodeUserId",
                table: "TimeClocks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RejectNote",
                table: "TimeClocks",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "RejectedAt",
                table: "TimeClocks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RejectedByUserId",
                table: "TimeClocks",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RequestNote",
                table: "TimeClocks",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ClockScreens",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    BranchId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    TokenHash = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    LastSeenAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClockScreens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClockScreens_Branches_BranchId",
                        column: x => x.BranchId,
                        principalTable: "Branches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TimeClocks_OneOpenPerUser",
                table: "TimeClocks",
                column: "UserId",
                unique: true,
                filter: "\"CheckOutTime\" IS NULL AND \"RejectedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_ClockScreens_BranchId",
                table: "ClockScreens",
                column: "BranchId");

            migrationBuilder.CreateIndex(
                name: "IX_ClockScreens_TokenHash",
                table: "ClockScreens",
                column: "TokenHash",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ClockScreens");

            migrationBuilder.DropIndex(
                name: "IX_TimeClocks_OneOpenPerUser",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CheckInPending",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CheckOutCodeUserId",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CheckOutMethod",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CheckOutPending",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "CodeUserId",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "RejectNote",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "RejectedAt",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "RejectedByUserId",
                table: "TimeClocks");

            migrationBuilder.DropColumn(
                name: "RequestNote",
                table: "TimeClocks");

            migrationBuilder.CreateIndex(
                name: "IX_TimeClocks_OneOpenPerUser",
                table: "TimeClocks",
                column: "UserId",
                unique: true,
                filter: "\"CheckOutTime\" IS NULL");
        }
    }
}
