import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import { setSession } from "@/lib/session";
import type { LoginResponse, ProblemDetails } from "@/lib/types";

// Anonim BFF ucu: davet kabulü. Proxy kullanılamaz (oturum şartı var) — davetli
// henüz login OLAMAZ. Kabulden sonra aynı şifreyle oturum açılır: kişi az önce yazdığı
// şifreyi bir daha yazmasın (kayıt ucuyla aynı desen).
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.token || !body?.password) {
    return NextResponse.json({ title: "Token ve şifre gerekli." }, { status: 400 });
  }

  const res = await fetch(`${API_BASE_URL}/api/auth/accept-invite`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ token: body.token, password: body.password, kvkkVersion: body.kvkkVersion, email: body.email }),
    cache: "no-store",
  });

  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      { title: problem?.detail ?? problem?.title ?? "Davet kabul edilemedi." },
      { status: res.status },
    );
  }

  const { email } = (await res.json()) as { email: string };
  // Oturum açılamazsa hesap yine açıktır; sayfa kişiyi girişe yollar.
  const loginRes = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ email, password: body.password }),
    cache: "no-store",
  }).catch(() => null);
  if (!loginRes?.ok) return NextResponse.json({ signedIn: false });
  await setSession((await loginRes.json()) as LoginResponse); // token gövdeye konmaz
  return NextResponse.json({ signedIn: true });
});
