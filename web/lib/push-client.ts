// Tarayıcı tarafı web push: izin iste → service worker'a abone ol → aboneliği sunucuya kaydet.
// iPhone'da yalnızca ana ekrana eklenmiş uygulamada çalışır (iOS kısıtı); canlıda HTTPS gerekir.

import { SW_URL } from "./pwa";

export type PushState = "unsupported" | "denied" | "available" | "subscribed";

// Bu cihazda bildirimi açık bırakan son adres. "Kapat" ve çıkış siler.
const SAVED_KEY = "shiftle.push.adres";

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

let syncing: Promise<PushState> | null = null;

// Uygulama her açıldığında ve girişten sonra cihaz ile sunucuyu eşitler: abonelik oturumu açan kişiye
// bağlanır, düşmüşse yenilenir (izin istemez). Olmasa telefon aboneliği düşürdüğünde ya da sunucu
// adresi ölü sayıp sildiğinde bildirim sessizce kesilir, zil ise "açık" demeye devam ederdi.
export function syncPush(): Promise<PushState> {
  return (syncing ??= sync().finally(() => { syncing = null; }));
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
  } catch {
    // Bağlantı yoksa cihazdaki duruma bakılır; bir sonraki açılışta yeniden denenir.
    return (await currentSubscription().catch(() => null)) ? "subscribed" : "available";
  }
}

export async function enablePush(): Promise<PushState> {
  if (!supported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "available";
  await subscribe();
  return "subscribed";
}

async function subscribe(): Promise<void> {
  const keyRes = await fetch("/api/proxy/api/push/public-key", { cache: "no-store" });
  if (!keyRes.ok) throw new Error("Push anahtarı alınamadı");
  const { publicKey } = (await keyRes.json()) as { publicKey: string };

  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));

  await saveSubscription(sub);
}

// Sunucu adresi ilk kez görüyorsa true döner.
async function saveSubscription(sub: PushSubscription): Promise<boolean> {
  const json = sub.toJSON();
  const res = await fetch("/api/proxy/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth }),
  });
  if (!res.ok) throw new Error("Abonelik kaydedilemedi");
  localStorage.setItem(SAVED_KEY, sub.endpoint);
  return ((await res.json()) as { isNew: boolean }).isNew;
}

export async function disablePush(): Promise<PushState> {
  if (!supported()) return "unsupported";
  await syncing;
  localStorage.removeItem(SAVED_KEY);
  const sub = await currentSubscription();
  if (sub) await drop(sub);
  return "available";
}

// Adresi hem sunucudan hem cihazdan siler.
async function drop(sub: PushSubscription): Promise<void> {
  await fetch("/api/proxy/api/push/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe();
}

// Uygulamada okunan bildirim telefonun bildirim ekranında kalmasın.
export async function clearDelivered(notificationId: string): Promise<void> {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  for (const n of (await reg?.getNotifications({ tag: notificationId })) ?? []) n.close();
}
