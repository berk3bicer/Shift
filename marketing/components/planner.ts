// Deneme çizelgesinin verisi ve kuralları. Kurallar gerçek denetleyiciyle aynı
// (src/Shift.Application/Common/Services/ShiftRuleChecker.cs): çakışma engeller; günlük 11 saat,
// haftalık 45 saat, farklı günler arası 11 saat dinlenme uyarır. Saatler haftanın başından ondalık.

export type Shift = { id: number; who: string | null; day: number; from: number; to: number };

export const DAYS = [
  { short: "Pzt", long: "Pazartesi", n: 7 },
  { short: "Sal", long: "Salı", n: 8 },
  { short: "Çar", long: "Çarşamba", n: 9 },
  { short: "Per", long: "Perşembe", n: 10 },
  { short: "Cum", long: "Cuma", n: 11 },
  { short: "Cmt", long: "Cumartesi", n: 12 },
  { short: "Paz", long: "Pazar", n: 13 },
] as const;

const E = "Elif Şahin", D = "Deniz Koç", M = "Mert Aydın", H = "Hakan Yıldız", S = "Selin Arslan", Z = "Zeynep Ateş", R = "Emre Doğan";

const RAW: [string | null, number, number, number][] = [
  [E, 0, 7, 15], [D, 0, 7.5, 15.5], [M, 0, 11, 19], [H, 0, 16, 23],
  [R, 1, 7, 15], [D, 1, 7.5, 15.5], [S, 1, 12, 20], [M, 1, 16, 23],
  [E, 2, 7, 15], [H, 2, 7.5, 15.5], [Z, 2, 10, 18], [S, 2, 16, 23],
  [R, 3, 7, 15], [D, 3, 7.5, 15.5], [M, 3, 11, 19], [H, 3, 16, 23],
  [E, 4, 8, 16], [D, 4, 7.5, 15.5], [Z, 4, 10, 18], [H, 4, 16, 23],
  [R, 5, 8, 16], [E, 5, 8, 16], [S, 5, 11, 19], [H, 5, 16, 23],
  [E, 6, 8, 16], [Z, 6, 10, 18], [null, 6, 16, 23],
];

export const INITIAL: Shift[] = RAW.map(([who, day, from, to], id) => ({ id, who, day, from, to }));

export const clock = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
export const hours = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
export const band = (s: Shift) => (s.from < 10 ? 0 : s.from < 15 ? 1 : 2);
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
