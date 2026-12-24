import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders, tooManyLogins } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import { setSession } from "@/lib/session";
import type { LoginResponse, ProblemDetails } from "@/lib/types";

// BFF login: tarayıcı buraya (same-origin) POST'lar → biz .NET'e gider, dönen token'ı
// httpOnly cookie'ye yazar. Token tarayıcı JS'ine HİÇ verilmez (gövdede dönmez).
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.email || !body?.password) {
    return NextResponse.json({ title: "E-posta ve şifre gerekli." }, { status: 400 });
  }

  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ email: body.email, password: body.password }),
    cache: "no-store",
  });

  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      {
        title: res.status === 429 ? tooManyLogins(res) : (problem?.detail ?? problem?.title ?? "Giriş başarısız."),
      },
      { status: res.status },
    );
  }

  const data = (await res.json()) as LoginResponse;
  await setSession(data); // token'lar cookie'ye; gövdeye koymuyoruz

  return NextResponse.json({ ok: true });
});
