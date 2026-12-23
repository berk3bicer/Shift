// Kurulum (ana ekrana ekleme) ve çevrimdışı durumunun tarayıcı tarafı. Bileşenler
// useSyncExternalStore ile okur: components/shell/InstallCard, OfflineBar.

// Geliştirmede service worker sayfa saklamaz (hash'siz CSS/JS bayatlar); bunu adresinden anlar.
export const SW_URL = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev=1";

type InstallEvent = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

// "prompt": tarayıcı kurulum penceresini açabiliyor (Android) · "ios": yalnız elle eklenir ·
// "none": zaten kurulu, masaüstü ya da desteklenmiyor
export type InstallWay = "prompt" | "ios" | "none";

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

// iPadOS kendini Mac olarak tanıtır; dokunmatik ekranından ayrılır.
function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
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
  if (isIos()) return "ios";
  // Masaüstünde kart çıkmaz; isteyen adres çubuğundaki simgeyle kurar.
  return installEvent && window.matchMedia("(pointer: coarse)").matches ? "prompt" : "none";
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
