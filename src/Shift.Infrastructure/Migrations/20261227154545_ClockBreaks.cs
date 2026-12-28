using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ClockBreaks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "RunsDailyWork",
                table: "Users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "TrackBreaks",
                table: "OvertimeSettings",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.CreateTable(
                name: "BreakTypes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Minutes = table.Column<int>(type: "integer", nullable: false),
                    Deduction = table.Column<int>(type: "integer", nullable: false),
                    SortOrder = table.Column<int>(type: "integer", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BreakTypes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ClockBreaks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    TimeClockId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    StartTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    EndTime = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    BreakTypeId = table.Column<Guid>(type: "uuid", nullable: true),
                    TypeName = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    PlannedMinutes = table.Column<int>(type: "integer", nullable: false),
                    Deduction = table.Column<int>(type: "integer", nullable: false),
                    StartMethod = table.Column<int>(type: "integer", nullable: false),
                    EndMethod = table.Column<int>(type: "integer", nullable: true),
                    StartCodeUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    EndCodeUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    EndPending = table.Column<bool>(type: "boolean", nullable: false),
                    RequestNote = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    DecidedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    RejectedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    RejectNote = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    CorrectedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    CorrectedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CorrectionNote = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClockBreaks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClockBreaks_TimeClocks_TimeClockId",
                        column: x => x.TimeClockId,
                        principalTable: "TimeClocks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BreakTypes_TenantId",
                table: "BreakTypes",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_ClockBreaks_OneUnfinished",
                table: "ClockBreaks",
                column: "TimeClockId",
                unique: true,
                filter: "\"EndTime\" IS NULL AND \"RejectedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_ClockBreaks_TimeClockId",
                table: "ClockBreaks",
                column: "TimeClockId");

            migrationBuilder.CreateIndex(
                name: "IX_ClockBreaks_UserId",
                table: "ClockBreaks",
                column: "UserId");

            // Var olan her işletme de iki mola türüyle başlar (yeni kayıtta BreakType.Defaults aynısını yazar).
            migrationBuilder.Sql("""
                INSERT INTO "BreakTypes" ("Id", "TenantId", "Name", "Minutes", "Deduction", "SortOrder", "IsActive", "CreatedAt")
                SELECT gen_random_uuid(), t."Id", d."Name", d."Minutes", d."Deduction", d."SortOrder", TRUE, now()
                FROM "Tenants" t
                CROSS JOIN (VALUES ('Yemek molası', 60, 1, 0), ('Kısa mola', 15, 0, 1)) AS d("Name", "Minutes", "Deduction", "SortOrder");
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BreakTypes");

            migrationBuilder.DropTable(
                name: "ClockBreaks");

            migrationBuilder.DropColumn(
                name: "RunsDailyWork",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "TrackBreaks",
                table: "OvertimeSettings");
        }
    }
}
