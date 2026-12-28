import { isPendingClock, lateLeaveMinutes } from "./clock-source";
import { currentBreak, startedBreaks } from "./clock-state";
import { addDaysIso, formatDayLong, formatDayRange, formatMonthYear, mondayOf } from "./date";
import { shiftMonth } from "./hours";
import { ShiftStatus } from "./types";
import type { OvertimeSettingsDto, ShiftDto, TimeClockDto, TimeOffRequestDto } from "./types";

// Puantaj'ın süzgeci: hangi tarihler, kim, hangi kayıtlar. Seçim adreste durur; yenilenince kaybolmaz.

// ── Tarih ──
export type PeriodKind = "day" | "week" | "month" | "range";
export interface Period { from: string; to: string; kind: PeriodKind }

/** Bir seferde en çok bu kadar gün açılır. */
export const MAX_DAYS = 92;

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const isDay = (v: string | undefined): v is string => {
  if (!v || !/^20\d{2}-\d{2}-\d{2}$/.test(v)) return false;
  const d = asDate(v);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
export const daysBetween = (from: string, to: string) => Math.round((asDate(to).getTime() - asDate(from).getTime()) / 86_400_000);
const monthEnd = (month: string) => addDaysIso(`${shiftMonth(month, 1)}-01`, -1);

export const dayPeriod = (day: string): Period => ({ from: day, to: day, kind: "day" });
export const weekPeriod = (day: string): Period => {
  const monday = mondayOf(asDate(day));
  return { from: monday, to: addDaysIso(monday, 6), kind: "week" };
};
export const monthPeriod = (month: string): Period => ({ from: `${month}-01`, to: monthEnd(month), kind: "month" });

/** İki gün → dönem. Tam hafta ve tam ay kendi adıyla anılır. */
export function periodOf(a: string, b: string): Period {
  const [from, to] = a <= b ? [a, b] : [b, a];
  if (from === to) return dayPeriod(from);
  const same = (p: Period) => p.from === from && p.to === to;
  const week = weekPeriod(from);
  if (same(week)) return week;
  const month = monthPeriod(from.slice(0, 7));
  return same(month) ? month : { from, to, kind: "range" };
}

/** Adresteki dönem; bozuk, gelecekte ya da çok uzunsa içinde bulunulan ay. */
export function readPeriod(q: { from?: string; to?: string; month?: string }, today: string): Period {
  if (isDay(q.from)) {
    const p = periodOf(q.from, isDay(q.to) ? q.to : q.from);
    if (p.from <= today && daysBetween(p.from, p.to) < MAX_DAYS) return p;
  }
  const month = q.month && /^20\d{2}-(0[1-9]|1[0-2])$/.test(q.month) && q.month <= today.slice(0, 7) ? q.month : today.slice(0, 7);
  return monthPeriod(month);
}

/** Oklar: aynı uzunlukta önceki ya da sonraki dönem. */
export function movePeriod(p: Period, step: 1 | -1): Period {
  if (p.kind === "month") return monthPeriod(shiftMonth(p.from.slice(0, 7), step));
  const days = (daysBetween(p.from, p.to) + 1) * step;
  return { ...p, from: addDaysIso(p.from, days), to: addDaysIso(p.to, days) };
}

export function periodLabel(p: Period, today: string): string {
  const year = p.to.slice(0, 4) === today.slice(0, 4) ? "" : ` ${p.to.slice(0, 4)}`;
  if (p.kind === "month") return formatMonthYear(p.from);
  if (p.kind === "day") return `${formatDayLong(p.from)}${year}`;
  return `${formatDayRange(p.from, p.to)}${year}`;
}

// ── Satırlar ──
export type Entry =
  | { kind: "clock"; key: string; userId: string; at: string; clock: TimeClockDto }
  | { kind: "leave"; key: string; userId: string; at: string; name: string; from: string; to: string; days: number; type: number }
  // Yayınlanmış vardiyası başladı, giriş kaydı yok.
  | { kind: "missing"; key: string; userId: string; at: string; name: string; shift: ShiftDto };

// Sunucudaki "giriş yapmadı" ile aynı pay (DaySummaryQuery).
const NO_SHOW_MINUTES = 15;

export function buildEntries({ clocks, leaves, shifts, watched, period, now }: {
  clocks: TimeClockDto[]; // dönemden bir gün önce başlar: gece yarısından önce giren görülsün
  leaves: TimeOffRequestDto[];
  shifts: ShiftDto[];
  watched: ReadonlySet<string>; // izinlerini de gördüğüm kişiler; ötekine "giriş yapmadı" denmez
  period: Period;
  now: string; // duvar saati
}): Entry[] {
  const today = now.slice(0, 10);
  const isCurrent = period.from <= today && today <= period.to;
  const inside = (day: string) => day >= period.from && day <= period.to;

  const records = clocks
    // Çıkışı yazılmamış eski kayıt, dönem bugünü kapsıyorsa görünür; karar bekleyen de bu ayın listesinde durur.
    .filter((c) => inside(c.checkInTime.slice(0, 10)) || (isCurrent && !c.rejected
      && (c.checkOutTime === null || (period.kind === "month" && (isPendingClock(c) || c.breaks.some((b) => b.endPending))))))
    .map((c): Entry => ({ kind: "clock", key: c.id, userId: c.userId, at: c.checkInTime, clock: c }));

  const off = leaves.flatMap((l): Entry[] => {
    const from = l.startDate > period.from ? l.startDate : period.from;
    const to = l.endDate < period.to ? l.endDate : period.to;
    if (from > to) return [];
    return [{ kind: "leave", key: l.id, userId: l.userId, at: `${from}T00:00:00`, name: l.userFullName ?? "", from, to, days: daysBetween(from, to) + 1, type: l.type }];
  });

  // Puantaj hiç kullanılmamış günde "giriş yapmadı" denmez.
  const used = new Set(clocks.filter((c) => !c.rejected).map((c) => c.checkInTime.slice(0, 10)));
  const ms = (iso: string) => Date.parse(`${iso.slice(0, 16)}Z`);
  const missing = shifts.flatMap((s): Entry[] => {
    const day = s.startTime.slice(0, 10);
    if (!s.userId || s.status === ShiftStatus.Draft || !watched.has(s.userId) || !inside(day) || !used.has(day)) return [];
    if (ms(s.startTime) + NO_SHOW_MINUTES * 60_000 >= ms(now)) return [];
    if (leaves.some((l) => l.userId === s.userId && l.startDate <= day && day <= l.endDate)) return [];
    const came = clocks.some((c) => c.userId === s.userId && !c.rejected
      && (c.scheduledStart?.slice(0, 16) === s.startTime.slice(0, 16)
        || (ms(c.checkInTime) < ms(s.endTime) && (c.checkOutTime === null || ms(c.checkOutTime) > ms(s.startTime)))));
    return came ? [] : [{ kind: "missing", key: s.id, userId: s.userId, at: s.startTime, name: s.userFullName ?? "", shift: s }];
  });

  return [...records, ...off, ...missing].sort((a, b) => b.at.localeCompare(a.at));
}

// ── Hangi kayıtlar ──
export type Show =
  | "iceride" | "molada" | "gec-gelen" | "erken-cikan" | "gec-cikan" | "cikis-yok"
  | "mola" | "mola-asan" | "izin" | "gelmeyen" | "bekleyen" | "elle" | "ret";

type Rules = Pick<OvertimeSettingsDto, "earlyLeaveGraceMinutes">;

const minutes = (from: string, to: string) => (Date.parse(`${to.slice(0, 19)}Z`) - Date.parse(`${from.slice(0, 19)}Z`)) / 60_000;

/** Kaç dakika aşıldı; süren molada şu ana kadar. Süresi olmayan mola aşılmaz. */
const overBreak = (c: TimeClockDto, now: string) =>
  startedBreaks(c).some((b) => b.plannedMinutes > 0 && Math.floor(minutes(b.startTime!, b.endTime ?? now)) > b.plannedMinutes);

/** Vardiyası bitti ama çıkışı yok. Vardiyasız girişte 16 saat beklenir. */
const noClockOut = (c: TimeClockDto, now: string) =>
  c.checkOutTime === null && (c.scheduledEnd ? now.slice(0, 16) > c.scheduledEnd.slice(0, 16) : minutes(c.checkInTime, now) > 16 * 60);

export function matches(e: Entry, show: Show | null, now: string, rules: Rules): boolean {
  // Bütün kayıtlarda henüz başlamamış izin en üste yığılmasın; "İzinli olanlar" hepsini gösterir.
  if (show === null) return e.kind !== "leave" || e.from <= now.slice(0, 10);
  if (show === "izin") return e.kind === "leave";
  if (show === "gelmeyen") return e.kind === "missing";
  if (e.kind !== "clock") return false;
  const c = e.clock;
  if (show === "ret") return c.rejected;
  if (c.rejected) return false;
  switch (show) {
    case "iceride": return c.checkOutTime === null;
    case "molada": return c.checkOutTime === null && !!currentBreak(c)?.startTime;
    case "gec-gelen": return c.isLate;
    case "erken-cikan": return !!c.checkOutTime && !!c.scheduledEnd && minutes(c.checkOutTime, c.scheduledEnd) > rules.earlyLeaveGraceMinutes;
    case "gec-cikan": return lateLeaveMinutes(c) !== null;
    case "cikis-yok": return noClockOut(c, now);
    case "mola": return startedBreaks(c).length > 0;
    case "mola-asan": return overBreak(c, now);
    case "bekleyen": return isPendingClock(c) || c.breaks.some((b) => !b.rejected && (b.waiting || b.endPending));
    case "elle": return c.corrected || c.method === "Added";
  }
}

export function showGroups({ isCurrent, seesLeave }: { isCurrent: boolean; seesLeave: boolean }): { label: string; options: { value: Show; label: string }[] }[] {
  return [
    ...(isCurrent ? [{ label: "Şu an", options: [
      { value: "iceride" as const, label: "İçeride olanlar" },
      { value: "molada" as const, label: "Molada olanlar" },
    ] }] : []),
    { label: "Giriş ve çıkış", options: [
      { value: "gec-gelen", label: "Geç gelenler" },
      { value: "erken-cikan", label: "Erken çıkanlar" },
      { value: "gec-cikan", label: "Geç çıkanlar" },
      { value: "cikis-yok", label: "Çıkış yapmayı unutanlar" },
    ] },
    { label: "Mola", options: [
      { value: "mola", label: "Mola yapanlar" },
      { value: "mola-asan", label: "Mola süresini aşanlar" },
    ] },
    // İzinleri görmeyen role "gelmedi" de denmez: kişi izinli olabilir.
    ...(seesLeave ? [{ label: "İzin ve gelmeyen", options: [
      { value: "izin" as const, label: "İzinli olanlar" },
      { value: "gelmeyen" as const, label: "Vardiyası olup giriş yapmayanlar" },
    ] }] : []),
    { label: "Kayıt", options: [
      { value: "bekleyen", label: "Onay bekleyenler" },
      { value: "elle", label: "Elle eklenen ya da düzeltilenler" },
      { value: "ret", label: "Reddedilenler" },
    ] },
  ];
}

/** Seçilen kişinin dönem özeti. Reddedilen kayıt sayılmaz. */
export function personSummary(entries: Entry[], today: string) {
  const clocks = entries.flatMap((e) => (e.kind === "clock" && !e.clock.rejected ? [e.clock] : []));
  return {
    days: new Set(clocks.map((c) => c.checkInTime.slice(0, 10))).size,
    worked: clocks.reduce((n, c) => n + (c.workedMinutes ?? 0), 0),
    late: clocks.filter((c) => c.isLate).length,
    rest: clocks.flatMap(startedBreaks).reduce((n, b) => n + (b.endTime ? Math.max(0, Math.floor(minutes(b.startTime!, b.endTime))) : 0), 0),
    leave: entries.reduce((n, e) => n + (e.kind === "leave" && e.from <= today ? daysBetween(e.from, e.to < today ? e.to : today) + 1 : 0), 0),
    missing: entries.filter((e) => e.kind === "missing").length,
  };
}
