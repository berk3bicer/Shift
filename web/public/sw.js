// Shift service worker — offline kabuğu + web push (bildirim sesi/titreşimi, uygulama kapalıyken de).
// Bu dosya değişince CACHE adını da artır: eski sürümün kopyaları activate'te silinir.
// Strateji:
//  - Navigasyon (sayfa) istekleri: network-first → başarılıyı cache'le → offline'da
//    saklanan kopyayı (alındığı saatle birlikte), o da yoksa /offline fallback'ini göster.
//  - Uygulama içi geçiş verisi (_rsc): hiç saklanmaz. Bağlantı yokken istek düşer, Next tam sayfa
//    geçişine döner ve üstteki kural çalışır.
//  - /_next/static/*: cache-first — SADECE burası; prod'da içerik-hash'li ve immutable.
//  - Diğer her şey (ikon, manifest, /_next/image): network-first →
//    offline'da cache fallback. Cache-first OLMAZ: URL'leri içerik-hash'li değil,
//    bayat veri/stil servis eder (F5 bayat-CSS kök nedeni buydu).
//  - /api/* HİÇ cache'lenmez (auth'lu, taze veri; mutasyon asla cache'lenmemeli).
const CACHE = "shift-v8";
// Dev (lib/pwa.ts "?dev=1" ile kaydeder): önbellekleme YOK (bayat CSS/JS sorunu); SW yalnız push için çalışır.
const DEV = new URL(self.location.href).searchParams.has("dev");
const OFFLINE_URL = "/offline";

// Sayfayı dosyalarıyla (betik, stil, yazı tipi) birlikte saklar; dosyalar eksik kalırsa kopya
// açılır ama düğmeleri çalışmaz. Yönlendirilmiş yanıt saklanmaz (oturum bitmişse giriş sayfasıdır).
const STATIC_FILES = /\/_next\/static\/[\w./~@%()[\]-]+\.(?:js|css|woff2)/g;
async function keepPage(path, freshMs = 0) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(path, { ignoreVary: true });
  if (saved && Date.now() - Date.parse(saved.headers.get("date") || "") < freshMs) return;
  const res = await fetch(path);
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  await cache.put(path, res);
  await Promise.all(
    [...new Set(html.match(STATIC_FILES))].map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file).catch(() => {});
    })
  );
}

self.addEventListener("install", (event) => {
  if (!DEV) event.waitUntil(keepPage(OFFLINE_URL).catch(() => {}));
  self.skipWaiting();
});

// Bugün ve Vardiyalar hiç doğrudan açılmamış olsa da bağlantısız görünsün: uygulama içi geçişler
// tam sayfa indirmez, bu yüzden açık sayfa bunları ayrıca ister (lib/pwa.ts keepOffline).
self.addEventListener("message", (event) => {
  if (DEV || !Array.isArray(event.data?.keep)) return;
  event.waitUntil(Promise.all(event.data.keep.map((path) => keepPage(path, 60 * 60_000).catch(() => {}))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Ağdan geleni cache'e kopyalayıp yanıtı döndürür (başarılıysa). Yönlendirilmiş yanıt saklanmaz:
// oturum bittiyse "Bugün" adresinin altına giriş sayfası yazılırdı.
function fetchAndCache(req) {
  return fetch(req).then((res) => {
    if (res.ok && !res.redirected) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  });
}

// Yalnız yönlendiren adresler: bağlantı yokken gidecekleri ekranın saklanan kopyasına gidilir.
const ALIASES = {
  "/": ["/today", "/dashboard", "/ekran"], // çıkışta sayfalar silindiği için şube ekranında ilk ikisi bulunmaz
  "/kisayol/giris-cikis": ["/today/clock", "/timeclock"],
  "/kisayol/vardiyalar": ["/today/shifts", "/schedule"],
};

// Saklanan sayfa, alındığı an başlığa yazılarak verilir; OfflineBar bunu okuyup ekranda söyler.
async function savedPage({ pathname, search }) {
  for (const path of ALIASES[pathname] || []) {
    if (await caches.match(path, { ignoreVary: true })) return Response.redirect(path);
  }
  // Adres birebir aranır: başka haftanın kopyası istenen hafta sanılmasın.
  const saved = await caches.match(pathname + search, { ignoreVary: true });
  if (!saved) return caches.match(OFFLINE_URL);
  const headers = new Headers(saved.headers);
  headers.delete("content-encoding"); // gövde çözülmüş hâlde saklanır
  headers.delete("content-length");
  headers.set("Server-Timing", `saklanan;desc="${saved.headers.get("date") || ""}"`);
  return new Response(saved.body, { status: 200, headers });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (DEV) return;
  if (req.method !== "GET") return; // mutasyonlar (POST/PUT/DELETE) asla cache'lenmez
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // yalnız kendi origin
  if (url.pathname.startsWith("/api/")) return; // auth/taze veri — cache'leme
  if (url.pathname.startsWith("/yonetim")) return; // kurucu ekranı cihazda iz bırakmasın
  if (url.searchParams.has("_rsc")) return; // uygulama içi geçiş verisi

  // Sayfa gezinmeleri: network-first, offline'da cache → /offline fallback.
  if (req.mode === "navigate") {
    event.respondWith(
      fetchAndCache(req).catch(() => savedPage(url))
    );
    return;
  }

  // İçerik-hash'li immutable varlıklar: cache-first (hızlı; URL değişince zaten yenisi iner).
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetchAndCache(req))
    );
    return;
  }

  // Gerisi: network-first, yalnız offline'da cache fallback — asla bayat servis etme.
  event.respondWith(
    fetchAndCache(req).catch(() => caches.match(req))
  );
});

// ── Web push ──
// Yük PushPipeline.cs'te kurulur: { notification: { title, body }, path, id, unread }.
// Bildirim HER ZAMAN gösterilir: iPhone, gelen bir push'u göstermeyen uygulamanın aboneliğini iptal
// eder. Uygulama o an kullanılıyorsa sessiz gösterilir, sesi sayfadaki zil çalar. iPhone'da sessiz
// gösterilmez: orada sayfa titretemez, telefon kendisi çalar ya da titrer (push-client.ts phoneRings).
const PHONE_RINGS = /AppleWebKit/.test(self.navigator.userAgent) && !/Chrom/.test(self.navigator.userAgent);
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    // Okunamayan yük: yine de bir bildirim gösterilir.
  }
  // Uygulama simgesindeki kırmızı sayı.
  if (data.unread > 0) event.waitUntil(Promise.resolve(self.navigator.setAppBadge?.(data.unread)).catch(() => {}));
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const inUse = !PHONE_RINGS && clients.some((c) => c.visibilityState === "visible" && c.focused);
      clients.forEach((c) => c.postMessage({ type: "bildirim" })); // zil beklemeden tazelensin
      return self.registration.showNotification(data.notification?.title || "Yeni bildirim", {
        body: data.notification?.body || "",
        lang: "tr",
        icon: "/icon-192x192.png",
        badge: "/icon-badge-96x96.png", // Android durum çubuğu: yalnız saydamlık kullanılır
        tag: data.id, // her bildirim ayrı durur, yenisi öncekini silmez
        ...(inUse ? { silent: true } : { vibrate: [120, 60, 120] }),
        data: { url: data.path || "/" },
      });
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Yalnız kendi adresimiz açılır; yükte başka bir site yazsa bile ana sayfaya gidilir.
  const wanted = new URL(event.notification.data?.url || "/", self.location.origin);
  const url = wanted.origin === self.location.origin ? wanted.href : "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async ([open]) => {
      if (!open) return self.clients.openWindow(url);
      const moving = open.navigate(url);
      await open.focus().catch(() => {});
      return moving.catch(() => self.clients.openWindow(url));
    })
  );
});
