// Pilot modu: panelde ücret, bordro, avans, bahşiş, belge ve fotoğraf kapalıyken site de onları anlatmaz.
// Panelin bayrağıyla (Pilot__OperationsOnly) aynı anlamda; site derlenirken NEXT_PUBLIC_PILOT_MODE=true verilir
// (deploy/yayinla.sh, sunucuda API bayrağı açıksa kendiliğinden verir). Kapalı içerik silinmedi: bayrağı kaldırıp
// yeniden derleyince her şey geri gelir. Bayrağa bağlı yerler: lib/modules.ts, ana sayfa bölümleri ve ürün görselleri.
export const OPERATIONS_ONLY = process.env.NEXT_PUBLIC_PILOT_MODE === "true";

/** Açıkken ilk, pilotta ikinci değeri verir. */
export function pilot<T>(open: T, closed: T): T {
  return OPERATIONS_ONLY ? closed : open;
}
