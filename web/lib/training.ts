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
  { title: "İlk gün: işletmeyi tanı", day: 1, steps: ["Giriş, soyunma yeri, depo ve tuvaleti gez.", "Ekiple tanış, vardiya sorumlusunun kim olduğunu öğren.", "Şalter, yangın tüpü ve ilk yardım dolabının yerini gör.", "Telefonundan giriş ve çıkış yapmayı dene."] },
  { title: "El yıkama ve hijyen", day: 1, steps: ["Saçını topla, iş kıyafetini giy, takılarını çıkar.", "Ellerini sabunla, parmak aralarını atlamadan yıka.", "Tek kullanımlık havluyla kurula.", "Çöp, para ya da telefona dokununca yeniden yıka."] },
  { title: "Müşteri karşılama", day: 3, needed: true, steps: ["Göz teması kur, selam ver.", "Ne aradığını sor, sözünü kesmeden dinle.", "Bilmediğin şeyi tahmin etme, vardiya sorumlusuna sor.", "İşi bitince teşekkür et, başka bir ihtiyacı var mı sor."] },
  { title: "Teslimat alma", day: 4, steps: ["İrsaliyeyi al, ürünleri tek tek say.", "Hasarlı ya da tarihi yakın olanı ayır.", "Eksiği irsaliyeye yazdır, vardiya defterine not düş.", "Eskiyi öne al, yeniyi arkaya yerleştir."] },
  { title: "Kasa ve sipariş alma", day: 2, needed: true, steps: ["Müşteriyi selamla, siparişi tekrar et.", "Seçenekleri ve ek isteği sor.", "Siparişi gir, tutarı söyle, ödemeyi al.", "Fişi ver, siparişi ilgili kişiye ilet."] },
  { title: "Raf ve vitrin düzeni", day: 5, steps: ["Son kullanma tarihi olan üründe eskiyi öne al.", "Etiketi ürünle ve fiyatla karşılaştır.", "Boş yerleri depodan tamamla.", "Camı sil, eksikleri vardiya defterine yaz."] },
  { title: "Şikâyet gelince", day: 6, steps: ["Sözünü kesme, ne olduğunu sonuna kadar dinle.", "Yapamayacağın şeye söz verme.", "Çözemiyorsan vardiya sorumlusunu çağır.", "Olanı vardiya defterine yaz."] },
  { title: "Kapanış", day: 10, needed: true, steps: ["Cihazları temizle ve kapat.", "Ürünleri yerine kaldır, eksikleri yaz.", "Yüzeyleri ve zemini temizle, çöpü çıkar.", "Kasayı say, tutarı yaz.", "Işık, klima, ocak ve kapıları kontrol edip çık."] },
];
