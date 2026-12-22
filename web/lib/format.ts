// Sayı biçimleri (Türkçe). Tutar ve süre gösterimi tek yerden.

const TRY = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2 });

/** 12450.5 → "₺12.450,50" */
export function formatMoney(amount: number): string {
  return TRY.format(amount);
}

/** Dakika → "7 sa 30 dk" · "45 dk" · "8 sa" */
export function formatDuration(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} dk`;
  if (m === 0) return `${h} sa`;
  return `${h} sa ${m} dk`;
}

/** Saat (ondalık) → "7,5 sa" · "7,25 sa" (en çok 2 hane; float gürültüsünü de yuvarlar) */
export function formatHours(hours: number): string {
  return `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(hours)} sa`;
}

/** 7.5 → "7,5" (en çok 2 hane) */
export const formatNumber = (n: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(n);
