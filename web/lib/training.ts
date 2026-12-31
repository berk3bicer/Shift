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
