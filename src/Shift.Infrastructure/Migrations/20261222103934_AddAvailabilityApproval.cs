using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddAvailabilityApproval : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "DecidedByUserId",
                table: "Availabilities",
                type: "uuid",
                nullable: true);

            // Mevcut kayıtları yönetici girmişti: onaylı (1) sayılır. Yeni kayıtların durumunu uygulama yazar.
            migrationBuilder.AddColumn<int>(
                name: "Status",
                table: "Availabilities",
                type: "integer",
                nullable: false,
                defaultValue: 1);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DecidedByUserId",
                table: "Availabilities");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "Availabilities");
        }
    }
}
