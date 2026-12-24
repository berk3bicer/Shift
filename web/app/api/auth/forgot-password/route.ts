import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";

// Anonim BFF ucu: şifremi unuttum. Backend e-posta kayıtlı olsa da olmasa da
// aynı 200'ü döner (enumeration koruması) — biz de aynen yansıtırız.
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.email) {
    return NextResponse.json({ title: "E-posta gerekli." }, { status: 400 });
  }

  const res = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ email: body.email }),
    cache: "no-store",
  });

  return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
});
