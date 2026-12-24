import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import type { ProblemDetails } from "@/lib/types";

// Anonim BFF ucu: bağlantı, oturumun olmadığı bir cihazda açılabilir.
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.token) return NextResponse.json({ title: "Bağlantı eksik." }, { status: 400 });

  const res = await fetch(`${API_BASE_URL}/api/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ token: body.token }),
    cache: "no-store",
  });
  if (res.ok) return NextResponse.json({ ok: true });

  const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
  return NextResponse.json(
    { title: res.status === 429 ? "Çok sık denendi. 15 dakika sonra tekrar dene." : (problem?.detail ?? "E-posta doğrulanamadı.") },
    { status: res.status },
  );
});
