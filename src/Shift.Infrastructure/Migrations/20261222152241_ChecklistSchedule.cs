using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ChecklistSchedule : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "BranchId",
                table: "Checklists",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Days",
                table: "Checklists",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "DueTime",
                table: "Checklists",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "NotifyMissed",
                table: "Checklists",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<Guid>(
                name: "PositionId",
                table: "Checklists",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsSkipped",
                table: "ChecklistRunItem",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "Kind",
                table: "ChecklistRunItem",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "Unit",
                table: "ChecklistRunItem",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Value",
                table: "ChecklistRunItem",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Kind",
                table: "ChecklistItems",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "Unit",
                table: "ChecklistItems",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Checklists_BranchId",
                table: "Checklists",
                column: "BranchId");

            migrationBuilder.CreateIndex(
                name: "IX_Checklists_PositionId",
                table: "Checklists",
                column: "PositionId");

            migrationBuilder.AddForeignKey(
                name: "FK_Checklists_Branches_BranchId",
                table: "Checklists",
                column: "BranchId",
                principalTable: "Branches",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Checklists_Positions_PositionId",
                table: "Checklists",
                column: "PositionId",
                principalTable: "Positions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Checklists_Branches_BranchId",
                table: "Checklists");

            migrationBuilder.DropForeignKey(
                name: "FK_Checklists_Positions_PositionId",
                table: "Checklists");

            migrationBuilder.DropIndex(
                name: "IX_Checklists_BranchId",
                table: "Checklists");

            migrationBuilder.DropIndex(
                name: "IX_Checklists_PositionId",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "BranchId",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "Days",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "DueTime",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "NotifyMissed",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "PositionId",
                table: "Checklists");

            migrationBuilder.DropColumn(
                name: "IsSkipped",
                table: "ChecklistRunItem");

            migrationBuilder.DropColumn(
                name: "Kind",
                table: "ChecklistRunItem");

            migrationBuilder.DropColumn(
                name: "Unit",
                table: "ChecklistRunItem");

            migrationBuilder.DropColumn(
                name: "Value",
                table: "ChecklistRunItem");

            migrationBuilder.DropColumn(
                name: "Kind",
                table: "ChecklistItems");

            migrationBuilder.DropColumn(
                name: "Unit",
                table: "ChecklistItems");
        }
    }
}
