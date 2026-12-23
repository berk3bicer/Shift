import { PEOPLE, type Position } from "./product/parts";

// Deneme çizelgesinin verisi ve kuralları. Kurallar gerçek denetleyiciyle aynı
// (src/Shift.Application/Common/Services/ShiftRuleChecker.cs): çakışma engeller; günlük 11 saat,
// haftalık 45 saat, farklı günler arası 11 saat dinlenme uyarır. Saatler haftanın başından ondalık.

export type Shift = { id: number; who: string | null; pos: Position; day: number; from: number; to: number };

export const DAYS = [
  { short: "Pzt", long: "Pazartesi", n: 7 },
  { short: "Sal", long: "Salı", n: 8 },
  { short: "Çar", long: "Çarşamba", n: 9 },
  { short: "Per", long: "Perşembe", n: 10 },
  { short: "Cum", long: "Cuma", n: 11 },
  { short: "Cmt", long: "Cumartesi", n: 12 },
  { short: "Paz", long: "Pazar", n: 13 },
] as const;
export const TODAY = 4;

const E = "Elif Şahin", R = "Emre Doğan", G = "Ece Demirtaş", S = "Selin Arslan", M = "Mert Aydın", D = "Deniz Koç", H = "Hakan Yıldız", Z = "Zeynep Ateş";

const RAW: [string | null, number, number, number][] = [
  [E, 0, 7, 15], [E, 2, 7, 15], [E, 4, 8, 16], [E, 5, 8, 16], [E, 6, 8, 16],
  [R, 1, 7, 15], [R, 3, 7, 15], [R, 5, 12, 20], [R, 6, 12, 20],
  [G, 0, 10, 18], [G, 1, 10, 18], [G, 3, 10, 18], [G, 4, 12, 20], [G, 5, 12, 20],
  [S, 1, 12, 20], [S, 2, 16, 23], [S, 3, 12, 20], [S, 4, 12, 20],
  [M, 0, 11, 19], [M, 1, 16, 23], [M, 3, 11, 19], [M, 4, 16, 23], [M, 5, 16, 23],
  [D, 0, 7.5, 15.5], [D, 1, 7.5, 15.5], [D, 3, 7.5, 15.5], [D, 4, 7, 15],
  [H, 0, 16, 23], [H, 2, 7.5, 15.5], [H, 3, 16, 23], [H, 5, 16, 23], [H, 6, 16, 23],
  [Z, 1, 9, 17], [Z, 2, 10, 18], [Z, 4, 10, 18], [Z, 6, 10, 18],
  [null, 6, 16, 23],
];

export const INITIAL: Shift[] = RAW.map(([who, day, from, to], id) => ({ id, who, pos: who ? PEOPLE[who] : "Kasiyer", day, from, to }));
/** Gösterimde Selin'e verilen açık vardiya. */
export const OPEN_ID = INITIAL.find((s) => !s.who)!.id;

const idOf = (who: string, day: number) => INITIAL.find((s) => s.who === who && s.day === day)!.id;
/** Gösterimde Elif'e fazla gelen vardiya (Emre, perşembe) ve sahibi gelemeyen vardiya (Hakan, cumartesi). */
export const EXTRA_ID = idOf(R, 3);
export const COVER_ID = idOf(H, 5);

export const clock = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
export const hours = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
export const weekHours = (list: Shift[], who: string) =>
  list.reduce((t, s) => (s.who === who ? t + s.to - s.from : t), 0);

export type Check = { block?: string; warnings: string[] };

export function check(list: Shift[], next: Shift): Check {
  const who = next.who;
  if (!who) return { warnings: [] };
  const mine = list.filter((s) => s.who === who && s.id !== next.id);
  const start = (s: Shift) => s.day * 24 + s.from;
  const end = (s: Shift) => s.day * 24 + s.to;

  if (mine.some((s) => start(s) < end(next) && end(s) > start(next)))
    return { block: `${who} o saatte zaten vardiyada (çakışma). Değişiklik yapılmadı.`, warnings: [] };

  const warnings: string[] = [];
  const day = mine.filter((s) => s.day === next.day).reduce((t, s) => t + s.to - s.from, next.to - next.from);
  if (day > 11) warnings.push(`Günlük 11 saat aşılıyor: ${DAYS[next.day].long} toplamı ${hours(day)} saat.`);
  const week = weekHours(mine, who) + next.to - next.from;
  if (week > 45) warnings.push(`Haftalık 45 saat aşılıyor: ${who} ${hours(week)} saat (fazla mesai).`);

  const prev = mine.filter((s) => end(s) <= start(next)).sort((a, b) => end(b) - end(a))[0];
  if (prev && prev.day !== next.day && start(next) - end(prev) < 11)
    warnings.push(`Yetersiz dinlenme: önceki vardiyayla arada ${hours(start(next) - end(prev))} saat var (en az 11).`);
  const after = mine.filter((s) => start(s) >= end(next)).sort((a, b) => start(a) - start(b))[0];
  if (after && after.day !== next.day && start(after) - end(next) < 11)
    warnings.push(`Yetersiz dinlenme: sonraki vardiyayla arada ${hours(start(after) - end(next))} saat var (en az 11).`);

  return { warnings };
}

export type Candidate = { name: string; group: 0 | 1 | 2; note?: string; now: number; after: number };

/** "Yerine kişi bul" listesi: uygun, olabilir, gelemez (src/Shift.Application/Features/ShiftCover ile aynı sıra). */
export function candidates(list: Shift[], shift: Shift): Candidate[] {
  const all = Object.keys(PEOPLE)
    .filter((name) => name !== shift.who)
    .map((name): Candidate => {
      const result = check(list, { ...shift, who: name });
      const now = weekHours(list, name);
      const note = result.block
        ? "O saatte vardiyası var"
        : PEOPLE[name] !== shift.pos
          ? `Pozisyonu ${PEOPLE[name]}`
          : result.warnings[0]?.split(":")[0];
      return { name, group: result.block ? 2 : note ? 1 : 0, note, now, after: now + shift.to - shift.from };
    })
    .sort((a, b) => a.group - b.group || a.now - b.now);
  const free = all.filter((c) => c.group < 2).slice(0, 3);
  return [...free, ...all.filter((c) => c.group === 2).slice(0, 4 - free.length)];
}
