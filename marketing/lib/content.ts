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
    detail: "Teknik bilgi gerektirmez: şubeni aç, pozisyonları seç, ekibini davet et. İlk vardiya programını aynı gün yayınla.",
    badge: "Kolay başlangıç",
  },
];

// Spec 1.5'ten türetilmiş KAVRAMSAL karşılaştırma (Tur 8 kuralı: marka değil KATEGORİ).
// "Tipik vardiya aracı" = yurt dışı odaklı vardiya/ekip uygulamaları kategorisi;
// "Tipik satış ve kasa sistemi" = satış odaklı yerli sistemler kategorisi.
// value: "full" | "partial" | "none" | metin. Shift sütunu vurgulanır.
// DÜRÜSTLÜK: henüz inşa edilmemiş modüller Shift sütununda faz etiketiyle ("var" gibi sunulmaz).
export const COMPARISON = {
  competitors: ["Shiftle", "Tipik vardiya aracı", "Tipik satış ve kasa sistemi"],
  rows: [
    { feature: "Vardiya & Havuz", values: ["full", "full", "none"] },
    { feature: OPERATIONS_ONLY ? "Görev panosu (Kanban)" : "Görev (Kanban + foto)", values: ["full", "partial", "none"] },
    { feature: "Stok & Tedarik", values: ["Faz 2", "none", "partial"] },
    { feature: "Sıcaklık & Hijyen Defteri", values: ["full", "none", "none"] },
    { feature: "İş Kanunu uyarıları", values: ["full", "none", "partial"] },
    { feature: "Türkçe Destek", values: ["full", "none", "full"] },
  ],
  footnote:
    "Marka değil kategori karşılaştırması: \"Tipik vardiya aracı\" = yurt dışı odaklı ekip/vardiya uygulamaları, \"Tipik satış ve kasa sistemi\" = satış odaklı sistemler. \"Planlanıyor\" = Shiftle yol haritasında, henüz yayında değil.",
};

// Spec 1.5 — TAM matris (/neden-shift sayfası). Landing'deki sade COMPARISON'ın genişletilmişi:
// 11 satır. Tur 8: kolonlar kavramsal kategori (marka ismi YOK). DÜRÜSTLÜK: spec Shift vizyonunu
// "Tam" yazar ama stok/tedarik henüz İNŞA EDİLMEDİ → Shift hücresinde faz etiketi
// gösterilir ("var" gibi sunulmaz).
export const COMPARISON_FULL = {
  competitors: ["Shiftle", "Tipik vardiya aracı", "Tipik satış ve kasa sistemi"],
  rows: [
    { feature: "Vardiya Planlama", values: ["full", "full", "temel"] },
    { feature: "Vardiya Havuzu / Takas", values: ["full", "full", "none"] },
    { feature: OPERATIONS_ONLY ? "Görev panosu (Kanban)" : "Görev (Kanban + foto)", values: ["full", "temel", "none"] },
    { feature: "Giriş-Çıkış & Mesai", values: ["full", "full", "kısmi"] },
    { feature: "Stok Takibi", values: ["Faz 2", "none", "temel"] },
    { feature: "Tedarik Yönetimi", values: ["Faz 2", "none", "none"] },
    { feature: "Sıcaklık & Hijyen Defteri", values: ["full", "none", "none"] },
    { feature: OPERATIONS_ONLY ? "İzin & Eğitim Takibi" : "İzin, Belge & Eğitim Takibi", values: ["full", "temel", "none"] },
    { feature: "İş Kanunu uyarıları", values: ["full", "none", "kısmi"] },
    { feature: "Türkçe Destek", values: ["full", "none", "full"] },
  ],
  footnote:
    "Marka değil kategori karşılaştırması — her kategori kendi işini iyi yapar; tablo kapsam farkını gösterir. \"Planlanıyor\" = Shiftle yol haritasında, henüz yayında değil.",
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
