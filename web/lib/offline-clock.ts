import { ApiClientError, sendOfflineClock } from "./api-client";
import type { ClockQrCode } from "./clock-qr";

// İnternet yokken yazılan giriş ve çıkışlar telefonda bekler, bağlantı gelince sırayla gönderilir
// (staff/OfflineClockSync). Kayıt kişiye bağlıdır: ortak telefonda başkası ne görür ne gönderir,
// çıkış yapılsa da silinmez, sahibi yeniden girince gider.
export interface OfflineClock {
  id: string;
  userId: string;
  branchId: string;
  leaving: boolean;
  at: number; // basıldığı ya da kodun okutulduğu an
  token: string | null; // okutulan kod
  error: string | null; // sunucu kabul etmedi; kişi görüp kaldırana kadar durur
}

const KEY = "shift_bekleyen_saat";
const EVENT = "shiftle:bekleyen-saat";

export const readRaw = () => {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
};

export function parseClocks(raw: string, userId: string): OfflineClock[] {
  try {
    return (JSON.parse(raw) as OfflineClock[]).filter((c) => c.userId === userId).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
}

function update(change: (list: OfflineClock[]) => OfflineClock[]) {
  localStorage.setItem(KEY, JSON.stringify(change(JSON.parse(readRaw()) as OfflineClock[])));
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeClocks(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

/** Son bekleyen işlemle aynıysa neden yazılamayacağı; yazılabiliyorsa null. */
export function repeatReason(waiting: OfflineClock[], leaving: boolean): string | null {
  const last = waiting.filter((c) => !c.error).at(-1);
  return last && last.leaving === leaving ? `${leaving ? "Çıkışın" : "Girişin"} zaten telefonda bekliyor.` : null;
}

/** Yazılamadıysa nedeni döner. */
export function keepClock(entry: { userId: string; branchId: string; leaving: boolean; at: number; code: ClockQrCode | null }): string | null {
  const repeat = repeatReason(parseClocks(readRaw(), entry.userId), entry.leaving);
  if (repeat) return repeat;
  const { code, ...rest } = entry;
  try {
    update((list) => [...list, { ...rest, branchId: code?.branchId ?? rest.branchId, id: crypto.randomUUID(), token: code?.token ?? null, error: null }]);
    return null;
  } catch {
    return "Telefon kaydedemedi. Yöneticine haber ver, saatini elle eklesin.";
  }
}

export const dropClock = (id: string) => update((list) => list.filter((c) => c.id !== id));

/** İnternet ya da sunucu yok: işlem sonra yeniden denenebilir. */
export const isUnreachable = (err: unknown) => !(err instanceof ApiClientError) || err.status === 0 || err.status >= 502; // 0: api-client bağlantı kuramadı

// Sunucunun kararı: yeniden göndermek sonucu değiştirmez.
const isRefused = (err: unknown) => err instanceof ApiClientError && [400, 403, 404, 409].includes(err.status);

let sending = false;

/** Bekleyenleri sırayla gönderir; ulaşılamazsa durur. Gönderilenleri döner. */
export async function sendClocks(userId: string): Promise<OfflineClock[]> {
  if (sending) return [];
  sending = true;
  const sent: OfflineClock[] = [];
  try {
    for (const c of parseClocks(readRaw(), userId).filter((x) => !x.error)) {
      try {
        await sendOfflineClock({ branchId: c.branchId, leaving: c.leaving, token: c.token, secondsAgo: Math.max(0, Math.round((Date.now() - c.at) / 1000)) });
        dropClock(c.id);
        sent.push(c);
      } catch (err) {
        if (!isRefused(err)) break;
        update((list) => list.map((x) => (x.id === c.id ? { ...x, error: (err as Error).message } : x)));
      }
    }
  } finally {
    sending = false;
  }
  return sent;
}
