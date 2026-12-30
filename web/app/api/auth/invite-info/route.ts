import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import type { ProblemDetails } from "@/lib/types";

// Anonim BFF ucu: davet sayfası açılınca kimin, hangi işletmeye katılacağını okur (accept-invite deseni).
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.token) {
    return NextResponse.json({ title: "Token gerekli." }, { status: 400 });
  }

  const res = await fetch(`${API_BASE_URL}/api/auth/invite-info`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ token: body.token }),
    cache: "no-store",
  }).catch(() => null);
  if (!res) return NextResponse.json({ title: "Sunucuya ulaşılamadı." }, { status: 502 });

  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      { title: problem?.detail ?? problem?.title ?? "Davet okunamadı." },
      { status: res.status },
    );
  }
  return NextResponse.json(await res.json());
});
