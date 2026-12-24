import { NextResponse } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import type { ProblemDetails } from "@/lib/types";

// Anonim BFF ucu: şifre sıfırlama (linkteki token + yeni şifre).
export const POST = ownPagesOnly(async (req) => {
  const body = await req.json().catch(() => null);
  if (!body?.token || !body?.newPassword) {
    return NextResponse.json({ title: "Token ve yeni şifre gerekli." }, { status: 400 });
  }

  const res = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientHeaders(req.headers) },
    body: JSON.stringify({ token: body.token, newPassword: body.newPassword }),
    cache: "no-store",
  });

  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
    return NextResponse.json(
      { title: problem?.detail ?? problem?.title ?? "Şifre sıfırlanamadı." },
      { status: res.status },
    );
  }

  return NextResponse.json(await res.json());
});
