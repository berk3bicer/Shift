import type { TrainingCardDto, TrainingPersonDto } from "@/lib/types";

/** İlk iki hafta: yeni gelenin sıralı planı bu kadar gün sürer (sunucuda TrainingRules.PlanDays). */
export const PLAN_DAYS = 14;
export const MAX_PHOTOS = 4;
export const MAX_STEPS = 12;

const DAY_MS = 86_400_000;

/** İşe başladığı günden beri kaçıncı gün (ilk gün = 1). */
export const dayNo = (startedOn: string, today: string) =>
  Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${startedOn}T00:00:00Z`)) / DAY_MS) + 1;

/** Bu kişinin öğrenmesi beklenen kartlar: herkesin kartı + kendi pozisyonunun kartı. */
export const cardsFor = (cards: TrainingCardDto[], positionId: string | null) =>
  cards.filter((c) => !c.positionId || c.positionId === positionId);

/** Kartı bilen kişi sayısı. */
export const knowersOf = (people: TrainingPersonDto[], cardId: string) =>
  people.filter((p) => p.marks.some((m) => m.cardId === cardId && m.approvedAt));

/** Yeni başlayanın durumu: kaç kart tamam, planda günü gelmiş ama bitmemiş olan hangisi. */
export function newcomerProgress(person: TrainingPersonDto, cards: TrainingCardDto[], today: string) {
  const day = dayNo(person.startedOn, today);
  const mine = cardsFor(cards, person.positionId);
  const done = new Set(person.marks.filter((m) => m.approvedAt).map((m) => m.cardId));
  const left = mine.filter((c) => !done.has(c.id));
  return { day, total: mine.length, done: mine.length - left.length, due: left.filter((c) => c.day !== null && c.day <= day) };
}

/** Hazır örnekler: işletme kendi ölçüsüne göre düzeltir; ölçü ve ayar bilerek yazılmaz. */
export const TRAINING_PRESETS: { title: string; day: number | null; needed?: boolean; steps: string[] }[] = [
  { title: "İlk gün: dükkânı tanı", day: 1, steps: ["Giriş, soyunma yeri, depo ve tuvaleti gez.", "Ekiple tanış, vardiya sorumlusunun kim olduğunu öğren.", "Şalter, yangın tüpü ve ilk yardım dolabının yerini gör.", "Telefonundan giriş ve çıkış yapmayı dene."] },
  { title: "El yıkama ve hijyen", day: 1, steps: ["Saçını topla, önlüğünü tak, takılarını çıkar.", "Ellerini sabunla, parmak aralarını atlamadan yıka.", "Tek kullanımlık havluyla kurula.", "Çöp, para ya da telefona dokununca yeniden yıka."] },
  { title: "Espresso çekme", day: 3, needed: true, steps: ["Portafiltreyi boşalt, sil ve kurula.", "Dozu tart, dağıt ve düz bas.", "Grubu kısa süre akıt, portafiltreyi tak, hemen başlat.", "Süreye ve akışa bak. Dışına çıkarsa öğütücü ayarı için haber ver.", "Grubu ve portafiltreyi temizle."] },
  { title: "Süt köpürtme", day: 4, steps: ["Soğuk sütü temiz pitcher'a gereken kadar koy.", "Çubuğu boşa üfle, ucunu yüzeyin hemen altına getir.", "Önce hava ver, sonra ucu indirip sütü döndür.", "Dokunamayacak kadar ısınmadan kes.", "Çubuğu hemen sil ve boşa üfle."] },
  { title: "Kasa ve sipariş alma", day: 2, needed: true, steps: ["Müşteriyi selamla, siparişi tekrar et.", "Boy, süt ve ek seçeneklerini sor.", "Siparişi gir, tutarı söyle, ödemeyi al.", "Fişi ver, siparişi bara ilet."] },
  { title: "Vitrin dizme", day: 5, steps: ["Son tüketim tarihine bak, eskiyi öne al.", "Ürünleri eldiven ya da maşayla diz.", "Etiket ve alerjen bilgisini karşılaştır.", "Camı sil, eksikleri vardiya defterine yaz."] },
  { title: "Alerjen sorusu", day: 6, steps: ["Tahmin etme, bilmiyorsan \"bakayım\" de.", "Alerjen listesinden ürünü bul.", "Ekipman paylaşılıyorsa müşteriye söyle.", "Emin olamıyorsan vardiya sorumlusuna sor."] },
  { title: "Kapanış", day: 10, needed: true, steps: ["Makineyi temizle, kapat ve gerekli yerleri boşalt.", "Açık ürünleri etiketle, dolaba kaldır.", "Yüzeyleri ve zemini temizle, çöpü çıkar.", "Dolap derecelerini kontrol et.", "Işık, klima, ocak ve kapıları kontrol edip çık."] },
];
