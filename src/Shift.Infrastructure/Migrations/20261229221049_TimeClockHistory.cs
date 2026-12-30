using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TimeClockHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TimeClockChanges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    TimeClockId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<int>(type: "integer", nullable: false),
                    ByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    FromIn = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    FromOut = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ToIn = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ToOut = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    Note = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TimeClockChanges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TimeClockChanges_TimeClocks_TimeClockId",
                        column: x => x.TimeClockId,
                        principalTable: "TimeClocks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TimeClockChanges_TimeClockId",
                table: "TimeClockChanges",
                column: "TimeClockId");

            migrationBuilder.CreateIndex(
                name: "IX_TimeClockChanges_UserId",
                table: "TimeClockChanges",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TimeClockChanges");
        }
    }
}
