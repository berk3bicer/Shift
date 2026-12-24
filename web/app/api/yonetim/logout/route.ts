import { NextResponse } from "next/server";
import { clearAdminToken } from "@/lib/admin-session";
import { ownPagesOnly } from "@/lib/own-pages";

export const POST = ownPagesOnly(async () => {
  await clearAdminToken();
  return NextResponse.json({ ok: true });
});
