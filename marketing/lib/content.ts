// Ürün/fiyat iddiaları dürüst tutulur: yayında olmayan modül "var" gibi anlatılmaz.
// Her bloğun üstünde kaynak bölüm işaretlidir. Pazarlama abartısı YOK — spec ne diyorsa o.

// Neden Shift — farklılaştırıcı kartlar (spec 1.5 / 2.3 / 2.4). Tur 8 kuralı: rakip ismi
// YOK — Shift'in yaptığı güçlü ve pozitif anlatılır. İkon adları lucide-react'ten.
export const WHY_CARDS = [
  {
    icon: "Scale",
    title: "İş Kanunu'na göre mesai",
    detail: "Fazla mesai, gece/tatil çarpanı, günlük 11 saat ve haftalık 45 saat sınırı otomatik. Başka coğrafyanın kurallarına göre değil, buraya göre.",
    badge: "Türkiye'ye göre",
  },
  {
    icon: "ShieldCheck",
    title: "Veriler ve yetkiler",
    detail: "Her işletme yalnızca kendi verisini görür, kimin neyi açacağını roller belirler. Bugün çekirdek ekip operasyonu tek yerde; stok yol haritasında.",
    badge: "Çekirdek tek yerde",
  },
  {
    icon: "MessagesSquare",
    title: "Türkçe, kafe diliyle",
    detail: "\"86 badem sütü\", \"vitrin buzdolabı\", \"açılış checklist'i\" — ekibinin konuştuğu dille. Türkçe destek, çeviri değil.",
    badge: "Yerel kazanç",
  },
  {
    icon: "Zap",
    title: "10 dakikada kurulum",
    detail: "Teknik bilgi gerektirmez: şubeni aç, pozisyonları seç, ekibini davet et. İlk vardiya programını aynı gün yayınla.",
    badge: "Kolay başlangıç",
  },
];

// Spec 1.5'ten türetilmiş KAVRAMSAL karşılaştırma (Tur 8 kuralı: marka değil KATEGORİ).
// "Tipik vardiya aracı" = yurt dışı odaklı vardiya/ekip uygulamaları kategorisi;
// "Tipik POS / adisyon" = satış odaklı yerli sistemler kategorisi.
// value: "full" | "partial" | "none" | metin. Shift sütunu vurgulanır.
// DÜRÜSTLÜK: henüz inşa edilmemiş modüller Shift sütununda faz etiketiyle ("var" gibi sunulmaz).
export const COMPARISON = {
  competitors: ["Shiftle", "Tipik vardiya aracı", "Tipik POS / adisyon"],
  rows: [
    { feature: "Vardiya & Havuz", values: ["full", "full", "none"] },
    { feature: "Görev (Kanban + foto)", values: ["full", "partial", "none"] },
    { feature: "Stok & Tedarik", values: ["Faz 2", "none", "partial"] },
    { feature: "Sıcaklık & Hijyen Defteri", values: ["full", "none", "none"] },
    { feature: "İş Kanunu Uyumu", values: ["full", "none", "partial"] },
    { feature: "KVKK Uyumu", values: ["full", "none", "full"] },
    { feature: "Türkçe Destek", values: ["full", "none", "full"] },
  ],
  footnote:
    "Marka değil kategori karşılaştırması: \"Tipik vardiya aracı\" = yurt dışı odaklı ekip/vardiya uygulamaları, \"Tipik POS / adisyon\" = satış odaklı sistemler. \"Yakında\" ve \"Planlanıyor\" = Shiftle yol haritasında, henüz yayında değil.",
};

// Spec 1.5 — TAM matris (/neden-shift sayfası). Landing'deki sade COMPARISON'ın genişletilmişi:
// 11 satır. Tur 8: kolonlar kavramsal kategori (marka ismi YOK). DÜRÜSTLÜK: spec Shift vizyonunu
// "Tam" yazar ama stok/tedarik/İK henüz İNŞA EDİLMEDİ → Shift hücresinde faz etiketi
// gösterilir ("var" gibi sunulmaz).
export const COMPARISON_FULL = {
  competitors: ["Shiftle", "Tipik vardiya aracı", "Tipik POS / adisyon"],
  rows: [
    { feature: "Vardiya Planlama", values: ["full", "full", "temel"] },
    { feature: "Vardiya Havuzu / Takas", values: ["full", "full", "none"] },
    { feature: "Görev (Kanban + foto)", values: ["full", "temel", "none"] },
    { feature: "Giriş-Çıkış & Mesai", values: ["full", "full", "kısmi"] },
    { feature: "Stok Takibi", values: ["Faz 2", "none", "temel"] },
    { feature: "Tedarik Yönetimi", values: ["Faz 2", "none", "none"] },
    { feature: "Sıcaklık & Hijyen Defteri", values: ["full", "none", "none"] },
    { feature: "İK / Personel", values: ["Faz 3", "temel", "none"] },
    { feature: "İş Kanunu Uyumu", values: ["full", "none", "kısmi"] },
    { feature: "KVKK Uyumu", values: ["full", "none", "full"] },
    { feature: "Türkçe Destek", values: ["full", "none", "full"] },
  ],
  footnote:
    "Marka değil kategori karşılaştırması — her kategori kendi işini iyi yapar; tablo kapsam farkını gösterir. \"Yakında\" ve \"Planlanıyor\" = Shiftle yol haritasında, henüz yayında değil.",
};

// Fiyat: şube başına aylık, yalnız kişi sayısına göre. Her özellik her şubede açık.
// Panelle AYNI kalmalı: src/Shift.Application/Common/Services/SubscriptionRules.cs (Pricing.Tiers).
export const PRICING = [
  { people: "1–10 kişi", max: 10, price: "499" },
  { people: "11–30 kişi", max: 30, price: "999" },
  { people: "31 ve üzeri", max: Infinity, price: "1.799" },
];
export const tierFor = (people: number) => PRICING.find((t) => people <= t.max)!;

// Deneme süresi panelde Tenant.TrialDays; değişirse burası da değişir.
export const TRIAL_NOTE = "30 gün ücretsiz. Kart bilgisi istemiyoruz.";

// Her şubede açık olanlar. Yalnız bugün çalışan özellik yazılır.
export const INCLUDED = [
  "Haftalık çizelge ve hafta şablonları",
  "Çizelgeyi yazdırma ve paylaşma",
  "Vardiya havuzu, takas ve yerine kişi bulma",
  "Görevler ve kontrol listeleri",
  "Şube ekranı, QR ve telefondan giriş-çıkış",
  "Fazla mesai ve bordro özeti",
  "İzin ve müsaitlik",
  "Personelin kendi saat ekranı",
  "Vardiya defteri",
  "Hijyen defteri",
  "Vardiya sonu sorusu ve teşekkür",
  "Eğitim kartları ve beceri tablosu",
  "Personel belge takibi",
  "Duyurular ve bildirimler",
  "Raporlar ve işçilik maliyeti",
  "Birden çok şube",
];

// Spec 2.3 / 10.3 / 12.1 — güven unsurları.
export const TRUST = [
  { title: "İş Kanunu uyumlu", detail: "Günlük 11 saat ve haftalık 45 saat sınırı; fazla mesai %50 zamlı, otomatik hesap ve uyarı." },
  { title: "Veriler işletmene özel", detail: "Her işletme yalnızca kendi verisini görür; bordroyu yalnız yöneticiler açar." },
  { title: "Türkçe, kafe diliyle", detail: "Arayüz ve jargon kafe operasyonuna göre kalibre — 10 dakikada başla." },
];
