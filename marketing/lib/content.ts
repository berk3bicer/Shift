import { OPERATIONS_ONLY } from "./pilot";

// Ürün/fiyat iddiaları dürüst tutulur: yayında olmayan modül "var" gibi anlatılmaz.
// Her bloğun üstünde kaynak bölüm işaretlidir. Pazarlama abartısı YOK — spec ne diyorsa o.

// Neden Shift — farklılaştırıcı kartlar (spec 1.5 / 2.3 / 2.4). Tur 8 kuralı: rakip ismi
// YOK — Shift'in yaptığı güçlü ve pozitif anlatılır. İkon adları lucide-react'ten.
export const WHY_CARDS = [
  {
    icon: "Scale",
    title: "İş Kanunu'na göre mesai",
    detail: OPERATIONS_ONLY
      ? "Haftalık 45 saati geçen süre işaretlenir; günlük 11 saat, gece çalışması ve dinlenme süresi çizelgede denetlenir. Başka ülkenin kurallarına göre değil, buraya göre."
      : "Fazla mesai, gece/tatil çarpanı, günlük 11 saat ve haftalık 45 saat sınırı otomatik. Başka ülkenin kurallarına göre değil, buraya göre.",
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
    title: "Türkçe, ekibin diliyle",
    detail: "\"Açılış listesi\", \"devir notu\", \"kim geç kaldı\": ekibinin konuştuğu dille. Türkçe destek, çeviri değil.",
    badge: "Yerel kazanç",
  },
  {
    icon: "Zap",
    title: "10 dakikada kurulum",
    detail: "Teknik bilgi gerektirmez: şubeni aç, alanına göre hazır gelen pozisyon ve listelerden seç, ekibini davet et. İlk vardiya programını aynı gün yayınla.",
    badge: "Kolay başlangıç",
  },
];

// Spec 1.5 — TAM matris (/neden-shiftle sayfası).
// Tur 8: kolonlar kavramsal kategori (marka ismi YOK). DÜRÜSTLÜK: spec Shift vizyonunu
// "Tam" yazar ama stok/tedarik henüz İNŞA EDİLMEDİ → Shift hücresinde faz etiketi
// gösterilir ("var" gibi sunulmaz).
// "Yok" yalnız kategorideki hiçbir üründe olmayan şeye yazılır; iddiayı kanıtlamak bize düşer.
// Yerli vardiya araçları 2026-12-31'de kendi sayfalarından kontrol edildi.
const SOME = "bazılarında";

export const COMPARISON_FULL = {
  competitors: ["Shiftle", "Tipik vardiya aracı"],
  rows: [
    { feature: "Vardiya Planlama", values: ["full", "full"] },
    { feature: "Vardiya Havuzu / Takas", values: ["full", "full"] },
    { feature: OPERATIONS_ONLY ? "Görev panosu (Kanban)" : "Görev (Kanban + foto)", values: ["full", SOME] },
    { feature: "Giriş-Çıkış & Mesai", values: ["full", "full"] },
    { feature: "Stok Takibi", values: ["Faz 2", SOME] },
    { feature: "Tedarik Yönetimi", values: ["Faz 2", SOME] },
    { feature: "Sıcaklık & Hijyen Defteri", values: ["full", SOME] },
    { feature: OPERATIONS_ONLY ? "İzin & Eğitim Takibi" : "İzin, Belge & Eğitim Takibi", values: ["full", SOME] },
    { feature: "İş Kanunu uyarıları", values: ["full", SOME] },
    { feature: "Türkçe Destek", values: ["full", SOME] },
  ],
  footnote:
    "Marka değil kategori karşılaştırması. \"Bazılarında\" = üründen ürüne değişir, almadan önce sor. \"Planlanıyor\" = Shiftle yol haritasında, henüz yayında değil.",
};

// Deneme süresi panelde Tenant.TrialDays; değişirse burası da değişir.
export const TRIAL_NOTE = "30 gün ücretsiz. Kart bilgisi istemiyoruz.";

// Her şubede açık olanlar. Yalnız bugün çalışan özellik yazılır.
export const INCLUDED = [
  "Haftalık çizelge ve hafta şablonları",
  "Çizelgeyi yazdırma ve paylaşma",
  "Yayın öncesi kontrol ve bildirim",
  "Vardiya havuzu, takas ve yerine kişi bulma",
  "Görevler, kontrol listeleri ve günü kapatma",
  "Şube ekranı, QR ile giriş-çıkış ve mola kaydı",
  "İnternet yokken bekleyen giriş-çıkış",
  ...(OPERATIONS_ONLY ? ["Fazla mesai takibi"] : ["Fazla mesai, bordro ve ay kapanışı"]),
  "Puantaj cetveli, düzeltme geçmişi ve Excel",
  ...(OPERATIONS_ONLY ? [] : ["Avans, kesinti ve ek ödeme"]),
  "Yıllık izin bakiyesi ve müsaitlik",
  "Personelin kendi saat ekranı ve onayı",
  "Vardiya defteri",
  "Hijyen defteri",
  "Vardiya sonu sorusu ve teşekkür",
  "Eğitim kartları ve beceri tablosu",
  ...(OPERATIONS_ONLY ? [] : ["Personel belge takibi ve belge dosyaları"]),
  "E-postasız ekleme ve davet kodu",
  "İşe giriş ve çıkış listesi",
  "Duyurular, kim okudu ve bildirimler",
  OPERATIONS_ONLY ? "Çalışılan saat raporları" : "Raporlar ve işçilik maliyeti",
  "Birden çok şube",
];

// Spec 2.3 / 10.3 / 12.1 — güven unsurları.
export const TRUST = [
  { title: "İş Kanunu uyarıları", detail: "Günlük 11 saat ve haftalık 45 saat sınırı aşılacaksa plan yayınlanmadan uyarır. Uyarılar yardımcı bilgidir; hukuki danışmanlığın yerini tutmaz." },
  { title: "Veriler işletmene özel", detail: OPERATIONS_ONLY ? "Her işletme yalnızca kendi verisini görür; kimin neyi göreceğini roller belirler." : "Her işletme yalnızca kendi verisini görür; avans ve kesintiyi yalnız sahip yazar." },
  { title: "Türkçe, ekibin diliyle", detail: "Ekranlar ekibin günlük işine göre kuruldu, terim ezberletmez." },
];
