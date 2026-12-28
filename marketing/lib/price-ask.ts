// Fiyat formunun soruları. Değerler API'deki BusinessType ve PriceNeed ile, listeler web/lib/price-request.ts ile aynıdır
// (web testleri farkı yakalar).
export const BUSINESS_TYPES = [
  { value: 4, label: "Mağaza ve perakende" },
  { value: 5, label: "Yeme içme" },
  { value: 6, label: "Konaklama" },
  { value: 7, label: "Üretim ve depo" },
  { value: 8, label: "Sağlık, spor ve bakım" },
  { value: 9, label: "Hizmet" },
  { value: 10, label: "Diğer" },
];

export const PRICE_NEEDS = [
  { value: 1, label: "Vardiya planı" },
  { value: 2, label: "Giriş-çıkış takibi" },
  { value: 4, label: "Mesai ve ay sonu hesabı" },
  { value: 8, label: "Görev ve kontrol listeleri" },
  { value: 16, label: "İzin ve belge takibi" },
  { value: 32, label: "Ekiple haberleşme" },
];

// AskPriceValidator ile aynı sınırlar. 40 kişi "40 ve üzeri" demektir.
export const MAX_PEOPLE = 40;
export const MAX_BRANCHES = 50;
export const MAX_MESSAGE = 1000;
