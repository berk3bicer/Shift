using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class HygieneLogbook : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "InLogbook",
                table: "Checklists",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "InLogbook",
                table: "ChecklistRuns",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<decimal>(
                name: "Max",
                table: "ChecklistRunItem",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Min",
                table: "ChecklistRunItem",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Max",
                table: "ChecklistItems",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Min",
                table: "ChecklistItems",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ChecklistReadings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    ChecklistRunItemId = table.Column<Guid>(type: "uuid", nullable: false),
                    Value = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    IsOut = table.Column<bool>(type: "boolean", nullable: false),
                    Correction = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChecklistReadings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ChecklistReadings_ChecklistRunItem_ChecklistRunItemId",
                        column: x => x.ChecklistRunItemId,
                        principalTable: "ChecklistRunItem",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChecklistReadings_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ChecklistReadings_ChecklistRunItemId",
                table: "ChecklistReadings",
                column: "ChecklistRunItemId");

            migrationBuilder.CreateIndex(
                name: "IX_ChecklistReadings_UserId",
                table: "ChecklistReadings",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ChecklistReadings");

            migrationBuilder.DropColumn(
                name: "InLogbook",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "InLogbook",
                table: "ChecklistRuns");

            migrationBuilder.DropColumn(
                name: "Max",
                table: "ChecklistRunItem");

            migrationBuilder.DropColumn(
                name: "Min",
                table: "ChecklistRunItem");

            migrationBuilder.DropColumn(
                name: "Max",
                table: "ChecklistItems");

            migrationBuilder.DropColumn(
                name: "Min",
                table: "ChecklistItems");
        }
    }
}
