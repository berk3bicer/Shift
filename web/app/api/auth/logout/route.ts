import { NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import { clearSession, getRefreshToken } from "@/lib/session";

// Oturumu kapat: yenileme token'ını API'de iptal et, cookie'leri sil.
// API'ye ulaşılamasa da çıkış başarılıdır (cihazda oturum kalmaz).
export const POST = ownPagesOnly(async () => {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    }).catch(() => null);
  }
  await clearSession();
  return NextResponse.json({ ok: true });
});
