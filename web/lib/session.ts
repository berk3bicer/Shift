import "server-only";
import { cookies } from "next/headers";
import { requestRefresh, type SessionTokens } from "./backend";

// Oturum, httpOnly cookie'lerde tutulur — tarayıcı JS'i token'ları GÖRMEZ (XSS'e kapalı).
// Yalnız Next SUNUCUSU (route handler, server component, proxy.ts) erişir.
//   shift_token   : kısa ömürlü erişim token'ı (backend Jwt:AccessTokenMinutes)
//   shift_refresh : 30 günlük yenileme token'ı; her yenilemede değişir, süre baştan başlar
export const SESSION_COOKIE_NAME = "shift_token";
export const REFRESH_COOKIE_NAME = "shift_refresh";

const REFRESH_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // API ile aynı: RefreshToken.Lifetime
const FALLBACK_MAX_AGE_SECONDS = 60 * 60; // exp okunamayan token (mock modu)
const EXPIRY_MARGIN_SECONDS = 30; // istek yoldayken dolmasın

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production", // dev http'de cookie set edilebilsin
    path: "/",
    maxAge,
  };
}

// Token'ın kalan ömrü (sn). İmza burada DOĞRULANMAZ (o iş API'nin); yalnız süre okunur.
function secondsLeft(token: string): number | null {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { exp?: number };
    return typeof exp === "number" ? exp - Math.floor(Date.now() / 1000) : null;
  } catch {
    return null;
  }
}

export function isAccessTokenFresh(token: string | undefined): token is string {
  if (!token) return false;
  const left = secondsLeft(token);
  return left === null || left > EXPIRY_MARGIN_SECONDS;
}

// Yazılacak cookie'ler — route handler (cookies()) ve proxy.ts (NextResponse) ortak kullanır.
export function sessionCookies({ token, refreshToken }: { token: string; refreshToken?: string }) {
  const list = [
    { name: SESSION_COOKIE_NAME, value: token, options: sessionCookieOptions(Math.max(0, secondsLeft(token) ?? FALLBACK_MAX_AGE_SECONDS)) },
  ];
  if (refreshToken) {
    list.push({ name: REFRESH_COOKIE_NAME, value: refreshToken, options: sessionCookieOptions(REFRESH_MAX_AGE_SECONDS) });
  }
  return list;
}

export async function setSession(tokens: { token: string; refreshToken?: string }): Promise<void> {
  const store = await cookies();
  for (const c of sessionCookies(tokens)) store.set(c.name, c.value, c.options);
}

export async function getToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function getRefreshToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(REFRESH_COOKIE_NAME)?.value ?? null;
}

// Yalnız ROUTE HANDLER: token dolmuşsa yeniler ve cookie'leri yazar. (Server component
// cookie yazamaz; sayfa isteklerinde yenilemeyi proxy.ts yapar.)
export async function getFreshToken(): Promise<string | null> {
  const token = (await getToken()) ?? undefined;
  if (isAccessTokenFresh(token)) return token;
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;
  const result: SessionTokens | "invalid" | "unavailable" = await requestRefresh(refreshToken);
  if (result === "unavailable") return null;
  if (result === "invalid") {
    await clearSession();
    return null;
  }
  await setSession(result);
  return result.token;
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
  store.delete(REFRESH_COOKIE_NAME);
}
