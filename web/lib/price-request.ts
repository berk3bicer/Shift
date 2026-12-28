import type { AdminPriceRequestDto } from "./types";

// İşletme alanları. Değerler BusinessType enum'uyla aynı (Tenant.cs); 0–3 eski kayıtlarda kalır, sorulmaz.
// Sitedeki fiyat formu aynı listeyi gösterir (marketing/lib/price-ask.ts).
export const BUSINESS_TYPES = [
  { value: 4, label: "Mağaza ve perakende" },
  { value: 5, label: "Yeme içme" },
  { value: 6, label: "Konaklama" },
  { value: 7, label: "Üretim ve depo" },
  { value: 8, label: "Sağlık, spor ve bakım" },
  { value: 9, label: "Hizmet" },
  { value: 10, label: "Diğer" },
];

// PriceNeed bayrakları (PriceRequest.cs).
export const PRICE_NEEDS = [
  { value: 1, label: "Vardiya planı" },
  { value: 2, label: "Giriş-çıkış takibi" },
  { value: 4, label: "Mesai ve ay sonu hesabı" },
  { value: 8, label: "Görev ve kontrol listeleri" },
  { value: 16, label: "İzin ve belge takibi" },
  { value: 32, label: "Ekiple haberleşme" },
];

export const needLabels = (needs: number) => PRICE_NEEDS.filter((n) => needs & n.value).map((n) => n.label);

/** Sürgünün sonu olan 40, "40 ve üzeri" demektir. */
export const teamText = (r: Pick<AdminPriceRequestDto, "people" | "branches">) =>
  `${r.people >= 40 ? "40 ve üzeri" : r.people} kişi, ${r.branches} şube`;
