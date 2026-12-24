import { NextResponse, type NextRequest } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import { SCREEN_COOKIE_NAME, SCREEN_MAX_AGE_SECONDS, readScreen } from "@/lib/screen-cookie";
import { getFreshToken, sessionCookieOptions } from "@/lib/session";

// Yeni sürüm yayınlanınca sunucu yeniden başlar; aylarca açık kalan ekran bunu görüp kendini yeniler.
const RELEASE = String(Date.now());

const withScreen = (res: NextResponse, value: string) => {
  res.cookies.set(SCREEN_COOKIE_NAME, value, sessionCookieOptions(SCREEN_MAX_AGE_SECONDS));
  return res;
};

const removeScreen = (req: NextRequest, id: string, session: string) =>
  fetch(`${API_BASE_URL}/api/clock-screens/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { ...clientHeaders(req.headers), Authorization: `Bearer ${session}` },
    cache: "no-store",
  });

// Şube ekranı ~20 sn'de bir çağırır. 404: bu cihaz şube ekranı değil ya da bağlantısı kaldırıldı.
export async function GET(req: NextRequest) {
  const value = req.cookies.get(SCREEN_COOKIE_NAME)?.value;
  const screen = readScreen(value);
  const upstream = screen
    ? await fetch(`${API_BASE_URL}/api/clock-screens/code`, {
        headers: { ...clientHeaders(req.headers), "X-Clock-Screen": screen.token },
        cache: "no-store",
      }).catch(() => null)
    : undefined;

  if (!screen || upstream?.status === 401) {
    const res = NextResponse.json({ title: "Bu cihaz şube ekranı değil." }, { status: 404 });
    if (value) res.cookies.delete(SCREEN_COOKIE_NAME);
    return res;
  }
  if (!upstream?.ok) return NextResponse.json({ title: "Sunucuya ulaşılamadı." }, { status: 503 });
  return withScreen(NextResponse.json({ ...(await upstream.json()), release: RELEASE }), value!);
}

// Yönetici bu cihazı şube ekranı yapar. Anahtar yalnız çereze yazılır, yanıtta dönmez.
export const POST = ownPagesOnly(async (req) => {
  const session = await getFreshToken();
  if (!session) return NextResponse.json({ title: "Oturum yok." }, { status: 401 });

  const upstream = await fetch(`${API_BASE_URL}/api/clock-screens`, {
    method: "POST",
    headers: { ...clientHeaders(req.headers), Authorization: `Bearer ${session}`, "Content-Type": "application/json" },
    body: await req.text(),
    cache: "no-store",
  });
  if (!upstream.ok) return NextResponse.json(await upstream.json().catch(() => null), { status: upstream.status });

  // Cihaz başka bir şubenin ekranıysa eski kaydı listede sahipsiz kalmasın.
  const old = readScreen(req.cookies.get(SCREEN_COOKIE_NAME)?.value);
  if (old) await removeScreen(req, old.id, session).catch(() => null);

  const { id, token } = (await upstream.json()) as { id: string; token: string };
  return withScreen(NextResponse.json({ ok: true }), `${id}.${token}`);
});

// Ekranı bu cihazda kapatır: kayıt silinir, cihaz kod göstermeyi bırakır. Yetkiye sunucu bakar.
export const DELETE = ownPagesOnly(async (req) => {
  const session = await getFreshToken();
  if (!session) return NextResponse.json({ title: "Oturum yok." }, { status: 401 });

  const screen = readScreen(req.cookies.get(SCREEN_COOKIE_NAME)?.value);
  if (screen) {
    const upstream = await removeScreen(req, screen.id, session).catch(() => null);
    if (!upstream) return NextResponse.json({ title: "Sunucuya ulaşılamadı." }, { status: 503 });
    // 404: kayıt panelden zaten silinmiş, yalnız çerez kalmış.
    if (!upstream.ok && upstream.status !== 404)
      return NextResponse.json(await upstream.json().catch(() => null), { status: upstream.status });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SCREEN_COOKIE_NAME);
  return res;
});
