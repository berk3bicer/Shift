// Yasal sayfaların (KVKK metni, kullanım koşulları) ve sayfa altındaki iletişim bölümünün tek kaynağı.
// Veri sorumlusu gerçek kişi olabilir (KVKK m.3/1-ı): şirket kurulana kadar burada kişinin adı durur.
// Boş alan sayfada köşeli parantezle görünür ve "taslak" notu kalkmaz. Uydurma değer yazma.
export const LEGAL = {
  name: "Berke Biçer", // ad soyad; şirket kurulunca unvan
  place: "Maltepe, İstanbul", // ilçe ve il
  email: "merhaba@shiftle.com.tr", // posta kutusu Turhost'ta
  phone: "0538 447 20 12",
  host: "sunucu.com.tr", // sunucu firmasının adı. Metin sunucunun ve e-posta firmasının Türkiye'de olduğunu söyler; değilse metin de değişmeli.
};

export const LEGAL_READY = Object.values(LEGAL).every(Boolean);

// Panel, kişiye gösterdiği sürümü sunucuya kaydeder. İki metinden biri ya da kutuların cümlesi değişince
// web/lib/kvkk.ts ve KvkkText.cs ile birlikte artır; web testleri ("kvkk:") unutulanı yakalar.
export const LEGAL_VERSION = "2026-12-24";

export const LEGAL_DATE = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
  .format(new Date(LEGAL_VERSION.slice(0, 10)));
