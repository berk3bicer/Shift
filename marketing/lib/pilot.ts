// Pilot modu: panelde ücret, bordro, avans, bahşiş, belge ve fotoğraf kapalıyken site de onları anlatmaz.
// VARSAYILAN KAPALI: ayar verilmezse (yerelde de) bu bölümler görünmez. Panelin bayrağıyla (Pilot__OperationsOnly)
// aynı anlamda; deploy/yayinla.sh ikisini eşler. Kapalı içerik silinmedi: yalnız NEXT_PUBLIC_PILOT_MODE=false ile
// yeniden derleyince geri gelir. Bayrağa bağlı yerler: lib/modules.ts, ana sayfa bölümleri ve ürün görselleri.
export const OPERATIONS_ONLY = process.env.NEXT_PUBLIC_PILOT_MODE !== "false";

/** Açıkken ilk, pilotta ikinci değeri verir. */
export function pilot<T>(open: T, closed: T): T {
  return OPERATIONS_ONLY ? closed : open;
}
