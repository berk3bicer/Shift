using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ShiftNoteBook : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Category",
                table: "ShiftNotes",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "ManagersOnly",
                table: "ShiftNotes",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "ResolvedAt",
                table: "ShiftNotes",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ResolvedByUserId",
                table: "ShiftNotes",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Subject",
                table: "ShiftNotes",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TaskId",
                table: "ShiftNotes",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ShiftNoteReads",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    ShiftNoteId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShiftNoteReads", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ShiftNoteReads_ShiftNotes_ShiftNoteId",
                        column: x => x.ShiftNoteId,
                        principalTable: "ShiftNotes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ShiftNoteReads_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ShiftNotes_ResolvedByUserId",
                table: "ShiftNotes",
                column: "ResolvedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ShiftNotes_TaskId",
                table: "ShiftNotes",
                column: "TaskId");

            migrationBuilder.CreateIndex(
                name: "IX_ShiftNoteReads_ShiftNoteId_UserId",
                table: "ShiftNoteReads",
                columns: new[] { "ShiftNoteId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ShiftNoteReads_UserId",
                table: "ShiftNoteReads",
                column: "UserId");

            migrationBuilder.AddForeignKey(
                name: "FK_ShiftNotes_Tasks_TaskId",
                table: "ShiftNotes",
                column: "TaskId",
                principalTable: "Tasks",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_ShiftNotes_Users_ResolvedByUserId",
                table: "ShiftNotes",
                column: "ResolvedByUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ShiftNotes_Tasks_TaskId",
                table: "ShiftNotes");

            migrationBuilder.DropForeignKey(
                name: "FK_ShiftNotes_Users_ResolvedByUserId",
                table: "ShiftNotes");

            migrationBuilder.DropTable(
                name: "ShiftNoteReads");

            migrationBuilder.DropIndex(
                name: "IX_ShiftNotes_ResolvedByUserId",
                table: "ShiftNotes");

            migrationBuilder.DropIndex(
                name: "IX_ShiftNotes_TaskId",
                table: "ShiftNotes");

            migrationBuilder.DropColumn(
                name: "Category",
                table: "ShiftNotes");

            migrationBuilder.DropColumn(
                name: "ManagersOnly",
                table: "ShiftNotes");

            migrationBuilder.DropColumn(
                name: "ResolvedAt",
                table: "ShiftNotes");

            migrationBuilder.DropColumn(
                name: "ResolvedByUserId",
                table: "ShiftNotes");

            migrationBuilder.DropColumn(
                name: "Subject",
                table: "ShiftNotes");

            migrationBuilder.DropColumn(
                name: "TaskId",
                table: "ShiftNotes");
        }
    }
}
