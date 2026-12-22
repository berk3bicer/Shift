import { NextResponse } from "next/server";
import { clearAdminToken } from "@/lib/admin-session";

export async function POST() {
  await clearAdminToken();
  return NextResponse.json({ ok: true });
}
