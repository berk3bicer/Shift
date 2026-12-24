import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import ClockScreen from "@/components/timeclock/ClockScreen";
import { REFRESH_COOKIE_NAME, SESSION_COOKIE_NAME } from "@/lib/session";

export const metadata: Metadata = { title: "Şube ekranı | Shiftle" };
export const viewport: Viewport = { themeColor: "#2e1e16" }; // pano koyu, tarayıcı çubuğu da öyle

// Dükkânda duran cihaz: oturum istemez (proxy.ts), kimliği cihazdaki anahtardır. Kişi bilgisi göstermez.
// ?kapat=1: "Ekranı kapat"a basan yönetici giriş yapıp döndü, onay penceresi açık gelir.
export default async function ClockScreenPage({ searchParams }: { searchParams: Promise<{ kapat?: string }> }) {
  const [{ kapat }, store] = await Promise.all([searchParams, cookies()]);
  const signedIn = store.has(SESSION_COOKIE_NAME) || store.has(REFRESH_COOKIE_NAME);
  return <ClockScreen signedIn={signedIn} askClose={signedIn && kapat === "1"} />;
}
