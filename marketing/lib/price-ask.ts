// Fiyat formunun soruları. Değerler API'deki BusinessType ve PriceNeed ile, listeler web/lib/price-request.ts ile aynıdır
// (web testleri farkı yakalar).
export const BUSINESS_TYPES: { value: number; label: string; group?: string }[] = [
  { value: 1, label: "Restoran", group: "Yeme içme" },
  { value: 0, label: "Kafe", group: "Yeme içme" },
  { value: 3, label: "Hızlı servis", group: "Yeme içme" },
  { value: 2, label: "Fırın ve pastane", group: "Yeme içme" },
  { value: 4, label: "Mağaza", group: "Satış" },
  { value: 11, label: "Market", group: "Satış" },
  { value: 12, label: "Akaryakıt istasyonu", group: "Satış" },
  { value: 6, label: "Otel ve konaklama", group: "Hizmet" },
  { value: 13, label: "Kuaför ve güzellik", group: "Hizmet" },
  { value: 14, label: "Spor salonu", group: "Hizmet" },
  { value: 15, label: "Klinik ve muayenehane", group: "Sağlık ve bakım" },
  { value: 16, label: "Bakım merkezi", group: "Sağlık ve bakım" },
  { value: 17, label: "Temizlik hizmeti", group: "Saha ve üretim" },
  { value: 18, label: "Güvenlik hizmeti", group: "Saha ve üretim" },
  { value: 7, label: "Üretim", group: "Saha ve üretim" },
  { value: 19, label: "Depo ve lojistik", group: "Saha ve üretim" },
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
