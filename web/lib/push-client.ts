// Tarayıcı tarafı web push: izin iste → service worker'a abone ol → aboneliği sunucuya kaydet.
// iPhone'da yalnızca ana ekrana eklenmiş uygulamada çalışır (iOS kısıtı); canlıda HTTPS gerekir.

import { installWay, subscribeInstall, SW_URL } from "./pwa";

export type PushState = "unsupported" | "denied" | "available" | "subscribed";

// Bu cihazda bildirimi açık bırakan son adres. "Kapat" ve çıkış siler.
const SAVED_KEY = "shiftle.push.adres";

// Kart kapatıldıysa ya da kişi bildirimi kendisi kapattıysa bir süre yeniden sorulmaz.
const SNOOZE_KEY = "shiftle.push.sonra";
const SNOOZE_MS = 30 * 86_400_000;

// Zil ve ana sayfadaki kart aynı durumu okur (useSyncExternalStore).
let state: PushState = "unsupported";
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function setState(next: PushState): PushState {
  state = next;
  notify();
  return next;
}

export function subscribePushState(listener: () => void): () => void {
  listeners.add(listener);
  const unsubscribe = subscribeInstall(listener); // kurulum kartı kapanınca sıra buna gelir
  return () => {
    listeners.delete(listener);
    unsubscribe();
  };
}

export const pushState = (): PushState => state;

export function snoozePush(): void {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()));
  } catch {}
  notify();
}

// Ana sayfada "bildirimleri aç" kartı çıksın mı: telefonda, kapalıyken ve kurulum kartı yokken.
export function pushOffered(): boolean {
  if (state !== "available" || installWay() !== "none" || !window.matchMedia("(pointer: coarse)").matches) return false;
  try {
    return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) >= SNOOZE_MS;
  } catch {
    return true;
  }
}

// iPhone ve Safari: sayfa telefonu titretemez, sesi de sessiz modda çıkmaz. Bu yüzden uygulama öndeyken
// de bildirimi telefon çalar (ses ya da titreşim), zil susar. Aynı ayrım sw.js'te de var.
export function phoneRings(): boolean {
  return /AppleWebKit/.test(navigator.userAgent) && !/Chrom/.test(navigator.userAgent);
}

// Uygulama simgesindeki kırmızı sayı. Yeni bildirimde sw.js artırır, okundukça burası düşürür.
export function setBadge(count: number): void {
  if (typeof navigator === "undefined" || !("setAppBadge" in navigator)) return;
  void (count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => {});
}

function supported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  return existing ?? (await navigator.serviceWorker.register(SW_URL, { scope: "/" }));
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

// Sunucu adresi kabul etmedi (400: kişinin açık rıza kaydı yok ya da adres geçersiz). Bağlantı hatası değildir.
class PushRefusedError extends Error {}

let syncing: Promise<PushState> | null = null;

// Uygulama her açıldığında ve girişten sonra cihaz ile sunucuyu eşitler: abonelik oturumu açan kişiye
// bağlanır, düşmüşse yenilenir (izin istemez). Olmasa telefon aboneliği düşürdüğünde ya da sunucu
// adresi ölü sayıp sildiğinde bildirim sessizce kesilir, zil ise "açık" demeye devam ederdi.
export function syncPush(): Promise<PushState> {
  return (syncing ??= sync().then(setState).finally(() => { syncing = null; }));
}

async function sync(): Promise<PushState> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    const saved = localStorage.getItem(SAVED_KEY);
    let sub = await currentSubscription();
    if (Notification.permission !== "granted" || (!sub && !saved)) return "available";
    if (sub && (await saveSubscription(sub)) && saved === sub.endpoint) {
      await drop(sub);
      sub = null;
    }
    if (!sub) await subscribe();
    return "subscribed";
  } catch (error) {
    if (error instanceof PushRefusedError) {
      // Bu cihaza bildirim gitmiyor: zil "açık" demesin, kart yeniden çıksın ki kişi rıza metnini okuyup açsın.
      localStorage.removeItem(SAVED_KEY);
      localStorage.removeItem(SNOOZE_KEY);
      await (await currentSubscription().catch(() => null))?.unsubscribe().catch(() => {});
      return "available";
    }
    // Bağlantı yoksa cihazdaki duruma bakılır; bir sonraki açılışta yeniden denenir.
    return (await currentSubscription().catch(() => null)) ? "subscribed" : "available";
  }
}

// consentVersion: kişinin ayrı açık rıza metnini sonuna kadar okuyup işaretlediği sürüm (sunucuda kayda geçer).
export async function enablePush(consentVersion: string): Promise<PushState> {
  if (!supported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return setState(permission === "denied" ? "denied" : "available");
  await subscribe(consentVersion);
  return setState("subscribed");
}

async function subscribe(consentVersion?: string): Promise<void> {
  const keyRes = await fetch("/api/proxy/api/push/public-key", { cache: "no-store" });
  if (!keyRes.ok) throw new Error("Push anahtarı alınamadı");
  const { publicKey } = (await keyRes.json()) as { publicKey: string };

  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));

  await saveSubscription(sub, consentVersion);
}

// Sunucu adresi ilk kez görüyorsa true döner.
async function saveSubscription(sub: PushSubscription, consentVersion?: string): Promise<boolean> {
  const json = sub.toJSON();
  const res = await fetch("/api/proxy/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, consentVersion }),
  });
  if (res.status === 400) throw new PushRefusedError("Abonelik kabul edilmedi");
  if (!res.ok) throw new Error("Abonelik kaydedilemedi");
  localStorage.setItem(SAVED_KEY, sub.endpoint);
  return ((await res.json()) as { isNew: boolean }).isNew;
}

// everywhere: kişi rızasını geri aldı; sunucu bütün cihazlarını siler. Sunucuya ulaşılamazsa hata fırlatılır ve
// cihaza dokunulmaz (rıza geri alındı sanılmasın). false: yalnız bu cihaz kapanır (kişinin seçimi ya da çıkış).
export async function disablePush(everywhere: boolean): Promise<PushState> {
  if (!supported()) return "unsupported";
  await syncing;
  if (everywhere) {
    const sub = await currentSubscription();
    const res = await unsubscribeOnServer(sub?.endpoint ?? "", true);
    if (!res.ok) throw new Error("Rıza geri alınamadı");
    localStorage.removeItem(SAVED_KEY);
    await sub?.unsubscribe().catch(() => {});
  } else {
    localStorage.removeItem(SAVED_KEY);
    const sub = await currentSubscription();
    if (sub) await drop(sub);
  }
  return setState("available");
}

const unsubscribeOnServer = (endpoint: string, withdraw: boolean) =>
  fetch("/api/proxy/api/push/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, withdraw }),
  });

// Yalnız bu cihazın adresini hem sunucudan hem cihazdan siler; sunucuya ulaşılamasa da cihaz kapanır.
async function drop(sub: PushSubscription): Promise<void> {
  await unsubscribeOnServer(sub.endpoint, false).catch(() => {});
  await sub.unsubscribe();
}

// Uygulamada okunan bildirim telefonun bildirim ekranında kalmasın.
export async function clearDelivered(notificationIds: string[]): Promise<void> {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  for (const n of (await reg?.getNotifications()) ?? []) if (notificationIds.includes(n.tag)) n.close();
}
