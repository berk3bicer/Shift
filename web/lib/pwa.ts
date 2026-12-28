// Kurulum (ana ekrana ekleme) ve çevrimdışı durumunun tarayıcı tarafı. Bileşenler
// useSyncExternalStore ile okur: components/shell/InstallCard, OfflineBar.

// Geliştirmede service worker sayfa saklamaz (hash'siz CSS/JS bayatlar); bunu adresinden anlar.
export const SW_URL = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";

type InstallEvent = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

// "prompt": tarayıcının ekleme penceresini buton açar (Android) · "none": kurulu, masaüstü ya da olmuyor.
// Kalanında pencereyi sayfa açamaz, kişi tarayıcının menüsünden ekler. iPhone'da navigator.share menüsünde
// "Ana Ekrana Ekle" YOK (iOS 27.2'de denendi), o yüzden buton onu açmaz, adımları gösterir.
export type GuideWay =
  | "safari-27" | "safari-26" | "safari" // Paylaş'ın yeri sürüme göre değişir
  | "ios-browser" // iPhone'da Chrome, Edge, Firefox
  | "ios-app" | "android-app" // başka uygulamanın içinde açılmış sayfa: ekleme yok, tarayıcıya geçilir
  | "firefox"; // Android Firefox
export type InstallWay = "prompt" | "none" | GuideWay;

/** Tarayıcı kimliğinden yol. touch: dokunmatik (iPadOS kendini Mac olarak tanıtır). */
export function guideWay(ua: string, touch: boolean): GuideWay | null {
  if (/iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && touch)) {
    if (/CriOS|FxiOS|EdgiOS/.test(ua)) return "ios-browser";
    const version = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
    if (!version || !ua.includes("Safari/")) return "ios-app";
    return version >= 27 ? "safari-27" : version === 26 ? "safari-26" : "safari";
  }
  if (!ua.includes("Android")) return null;
  return /; wv\)/.test(ua) ? "android-app" : ua.includes("Firefox/") ? "firefox" : null;
}

/** Android'de uygulama içinde açılmış sayfayı Chrome'da açar. */
export const chromeIntent = (url: string) => {
  const { host, pathname, search, protocol } = new URL(url);
  return `intent://${host}${pathname}${search}#Intent;scheme=${protocol.slice(0, -1)};package=com.android.chrome;end`;
};

const SNOOZE_KEY = "shiftle-kurulum-sonra";
const SNOOZE_DAYS = 30;

let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // Olay bir kez gelir; kart henüz çizilmemiş olabilir, saklanır.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // tarayıcının kendi bandı yerine kartımız çıkar
    installEvent = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installEvent = null;
    notify();
  });
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true // iOS
  );
}

function isSnoozed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_DAYS * 86_400_000;
  } catch {
    return false; // depolama kapalıysa kart yine çalışsın
  }
}

export function installWay(): InstallWay {
  if (isStandalone() || isSnoozed()) return "none";
  // Masaüstünde kart çıkmaz; isteyen adres çubuğundaki simgeyle kurar.
  if (installEvent && window.matchMedia("(pointer: coarse)").matches) return "prompt";
  return guideWay(navigator.userAgent, navigator.maxTouchPoints > 1) ?? "none";
}

export function snoozeInstall(): void {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()));
  } catch {}
  notify();
}

// Tarayıcının kurulum penceresini açar. Olay tek kullanımlıktır: vazgeçilirse kart da kapanır.
export async function promptInstall(): Promise<void> {
  const event = installEvent;
  if (!event) return;
  installEvent = null;
  const { outcome } = await event.prompt();
  if (outcome === "dismissed") snoozeInstall();
  else notify();
}

// ── Çevrimdışı ──

export function subscribeOnline(listener: () => void): () => void {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

// Bağlantı gelip OTURUNCA çağırır: Wi-Fi bir gidip gelirken hemen yenilemek, kişiyi o sırada
// gittiği sayfadan geri atardı.
const SETTLE_MS = 1500;

export function onBackOnline(callback: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    if (navigator.onLine) timer = setTimeout(callback, SETTLE_MS);
  };
  const unsubscribe = subscribeOnline(schedule);
  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}

// Bu sayfa saklanan kopyadan açıldıysa kopyanın alındığı an (sw.js, Server-Timing ile bildirir).
export function savedCopyTime(): number | null {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const mark = nav?.serverTiming?.find((t) => t.name === "saklanan");
  const time = mark ? Date.parse(mark.description) : NaN;
  return Number.isNaN(time) ? null : time;
}

// Bu sayfaların kopyası saklansın; indirme ve saklama işini sw.js yapar (saatte bir tazeler).
export function keepOffline(paths: string[]): void {
  if (paths.length > 0) navigator.serviceWorker?.controller?.postMessage({ keep: paths });
}
