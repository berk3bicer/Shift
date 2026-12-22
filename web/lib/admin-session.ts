import "server-only";
import { cookies } from "next/headers";
import { sessionCookieOptions } from "./session";

// Kurucunun yönetim oturumu. İşletme oturumundan (shift_token) ayrı çerez; yenileme yok, süresi
// API'deki token ömrüyle aynı (8 saat). strict: başka siteden gelen istek bu çerezi taşımaz.
const ADMIN_COOKIE = "shift_admin";
const MAX_AGE_SECONDS = 8 * 60 * 60;

export async function setAdminToken(token: string): Promise<void> {
  (await cookies()).set(ADMIN_COOKIE, token, { ...sessionCookieOptions(MAX_AGE_SECONDS), sameSite: "strict" });
}

export async function getAdminToken(): Promise<string | null> {
  return (await cookies()).get(ADMIN_COOKIE)?.value ?? null;
}

export async function clearAdminToken(): Promise<void> {
  (await cookies()).delete(ADMIN_COOKIE);
}
