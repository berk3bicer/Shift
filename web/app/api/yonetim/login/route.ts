import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders, tooManyLogins } from "@/lib/backend";
import { setAdminToken } from "@/lib/admin-session";
import { ownPagesOnly } from "@/lib/own-pages";
import type { ProblemDetails } from "@/lib/types";

// Yönetim girişi: token httpOnly çereze yazılır, gövdede dönmez.
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.email || !body?.password) {
    return NextResponse.json({ title: "E-posta ve şifre gerekli." }, { status: 400 });
  }
  const res = await fetch(`${API_BASE_URL}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ email: body.email, password: body.password, code: body.code ?? null }),
    cache: "no-store",
  });
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      { title: res.status === 429 ? tooManyLogins(res) : (problem?.detail ?? "Giriş başarısız.") },
      { status: res.status },
    );
  }
  await setAdminToken(((await res.json()) as { token: string }).token);
  return NextResponse.json({ ok: true });
});
