import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { setAdminToken } from "@/lib/admin-session";
import type { ProblemDetails } from "@/lib/types";

// Yönetim girişi: token httpOnly çereze yazılır, gövdede dönmez.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.email || !body?.password) {
    return NextResponse.json({ title: "E-posta ve şifre gerekli." }, { status: 400 });
  }
  const res = await fetch(`${API_BASE_URL}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ email: body.email, password: body.password }),
    cache: "no-store",
  });
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      { title: res.status === 429 ? "Çok fazla deneme yapıldı. 5 dakika sonra tekrar dene." : (problem?.detail ?? "Giriş başarısız.") },
      { status: res.status },
    );
  }
  await setAdminToken(((await res.json()) as { token: string }).token);
  return NextResponse.json({ ok: true });
}
