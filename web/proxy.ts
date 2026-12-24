import { NextResponse, type NextRequest } from "next/server";
import { requestRefresh } from "@/lib/backend";
import { contentSecurityPolicy } from "@/lib/csp";
import { SCREEN_COOKIE_NAME } from "@/lib/screen-cookie";
import {
  REFRESH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  isAccessTokenFresh,
  sessionCookies,
} from "@/lib/session";

// Next 16: "Middleware" → "Proxy" (dosya proxy.ts, fonksiyon proxy). İşlev aynı.
// Rota koruması: oturum yoksa korumalı sayfalar → /login. Oturum varken /login'e
// gidersen → / (kök role göre yönlendirir: yönetici /dashboard, Staff /today).
// Erişim token'ı dolmuşsa burada SESSİZCE yenilenir (server component cookie yazamaz).
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Oturumsuz erişilebilir auth sayfaları: giriş + kayıt. Yeni sahibin henüz oturumu
  // yoktur → /register guard'ın DIŞINDA olmalı (yoksa kayıt ekranı /login'e sekerdi).
  const isAuthPage = pathname === "/login" || pathname === "/register";

  // Kurucunun yönetim ekranı: işletme oturumuyla ilgisi yok, kendi girişini sayfası denetler.
  if (pathname === "/yonetim" || pathname.startsWith("/yonetim/")) return page(req);

  // Şube ekranı: dükkândaki cihaz oturumsuz çalışır, kimliği cihazdaki anahtardır (app/api/ekran).
  if (pathname === "/ekran") return page(req);

  // Davet kabulü + şifre sıfırlama: e-postadaki linkten gelinir, davetlinin oturumu
  // OLAMAZ (IsActive=false) → guard dışı. Oturumlu birinin açması da zararsız —
  // login/register gibi /'a sektirme, sayfa kendi işini yapsın.
  const isTokenPage =
    pathname === "/sifre-unuttum" ||
    pathname.startsWith("/davet/") ||
    pathname.startsWith("/eposta-dogrula/") ||
    pathname.startsWith("/sifre-sifirla/");
  if (isTokenPage) return page(req);

  // /login?oturum=bitti: API token'ı reddetti (ör. imza anahtarı değişti). Eldeki erişim
  // token'ı yok sayılır; yoksa /login ↔ / arasında sonsuz yönlendirme olurdu.
  const rejected = pathname === "/login" && req.nextUrl.searchParams.has("oturum");
  const access = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  let hasSession = !rejected && isAccessTokenFresh(access);

  // Yanıta işlenecek cookie değişiklikleri (yönlendirme yanıtlarına da uygulanır).
  let apply = (res: NextResponse) => res;

  if (!hasSession) {
    const refreshToken = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    const result = refreshToken ? await requestRefresh(refreshToken) : "invalid";
    if (typeof result === "object") {
      hasSession = true;
      const next = sessionCookies(result);
      // Bu isteği işleyen sayfa da yeni token'ı görsün.
      for (const c of next) req.cookies.set(c.name, c.value);
      apply = (res) => {
        for (const c of next) res.cookies.set(c.name, c.value, c.options);
        return res;
      };
    } else if (access || refreshToken) {
      apply = (res) => {
        res.cookies.delete(SESSION_COOKIE_NAME);
        // API'ye ulaşılamadıysa yenileme token'ı kalır: API dönünce oturum sürer.
        if (result === "invalid") res.cookies.delete(REFRESH_COOKIE_NAME);
        return res;
      };
    }
  }

  if (!hasSession && !isAuthPage) {
    // Ekran yapılmış cihazda uygulama açılınca kod gelir; yönetici girişi oradaki bağlantıda.
    const isScreen = pathname === "/" && req.cookies.has(SCREEN_COOKIE_NAME);
    return apply(redirectTo(req, isScreen ? "/ekran" : "/login"));
  }
  // Kök role göre yönlendirir (Staff'ı /schedule'a düşürme).
  if (hasSession && isAuthPage) return apply(redirectTo(req, "/"));

  return apply(page(req));
}

// Sayfa yanıtı: betik anahtarı her istekte yenidir. Next onu istek başlığından okuyup kendi
// betiklerine yazar, tarayıcı da yanıt başlığından öğrenir.
function page(req: NextRequest) {
  const csp = contentSecurityPolicy(Buffer.from(crypto.randomUUID()).toString("base64"));
  const headers = new Headers(req.headers);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

function redirectTo(req: NextRequest, pathname: string) {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url);
}

// Statik dosyalar, API route'ları ve Next iç yollarını dışarıda tut.
// PWA varlıkları (manifest, service worker, ikonlar, offline fallback) auth guard'ının
// DIŞINDA olmalı: sw.js redirect'e düşerse SW kaydı reddedilir; manifest/ikonlar kurulum
// için oturumsuz da erişilebilmeli; /offline çevrimdışı fallback (oturum gerektirmez).
export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline|icon-192x192.png|icon-badge-96x96.png|icon-512x512.png|icon-maskable-512.png|apple-touch-icon.png|icon.svg).*)",
  ],
};
