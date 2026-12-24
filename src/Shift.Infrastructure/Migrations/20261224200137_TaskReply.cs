using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Shift.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TaskReply : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Reply",
                table: "Tasks",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReplyByUserId",
                table: "Tasks",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Tasks_ReplyByUserId",
                table: "Tasks",
                column: "ReplyByUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_Tasks_Users_ReplyByUserId",
                table: "Tasks",
                column: "ReplyByUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Tasks_Users_ReplyByUserId",
                table: "Tasks");

            migrationBuilder.DropIndex(
                name: "IX_Tasks_ReplyByUserId",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "Reply",
                table: "Tasks");

            migrationBuilder.DropColumn(
                name: "ReplyByUserId",
                table: "Tasks");
        }
    }
}
