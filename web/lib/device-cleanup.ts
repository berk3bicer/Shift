import { disablePush, setBadge, syncPush } from "./push-client";

// Ortak cihaz (şubedeki tablet, ödünç telefon): önceki kişinin sayfaları ve bildirimleri kalmasın.

// Çevrimdışı kullanım için saklanan sayfaları siler; /offline ve değişmeyen dosyalar kalır.
export async function clearCachedPages(): Promise<void> {
  if (!("caches" in window)) return;
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) {
      const { pathname } = new URL(req.url);
      if (pathname !== "/offline" && !pathname.startsWith("/_next/static/")) await cache.delete(req);
    }
  }
}

// Ağ yavaşsa ya da yoksa çıkış/giriş beklemesin; hata da engel olmasın.
function atMost(ms: number, work: Promise<unknown>): Promise<unknown> {
  return Promise.race([work.catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms))]);
}

// Çıkıştan ÖNCE: aboneliği silmek oturum ister.
export const beforeLogout = () => atMost(3000, disablePush(false)); // rıza sürer, yalnız bu cihaz
export const afterLogout = () => {
  setBadge(0);
  return atMost(3000, clearCachedPages());
};

// Girişten sonra: oturumu kendiliğinden bitmiş önceki kişinin sayfaları silinir, cihazda açık
// kalmış bildirim aboneliği artık bu kişiye bağlanır (yoksa başkasının bildirimleri gelirdi).
export const afterLogin = () => atMost(3000, Promise.all([clearCachedPages(), syncPush()]));
