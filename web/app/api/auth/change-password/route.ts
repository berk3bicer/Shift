import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders, tooManyLogins } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import { getFreshToken, getRefreshToken } from "@/lib/session";
import type { ProblemDetails } from "@/lib/types";

// Şifre değiştirme: bu cihazın yenileme token'ı çerezden eklenir, onun oturumu açık kalır.
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.currentPassword || !body?.newPassword) {
    return NextResponse.json({ title: "Şimdiki ve yeni şifreni yaz." }, { status: 400 });
  }
  const token = await getFreshToken();
  if (!token) return NextResponse.json({ title: "Oturumun kapanmış. Yeniden giriş yap." }, { status: 401 });

  const res = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers), Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      refreshToken: await getRefreshToken(),
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      { title: res.status === 429 ? tooManyLogins(res) : (problem?.detail ?? problem?.title ?? "Şifre değiştirilemedi.") },
      { status: res.status },
    );
  }
  return NextResponse.json({ ok: true });
});
