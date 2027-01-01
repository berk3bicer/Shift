import { ShiftStatus, type PositionDto, type ShiftDto, type StaffDto } from "./types";

// Ana sayfadaki günün saat çizgisi: kim kaçtan kaça çalışıyor. Zamanlar bugünün 00:00'ından
// itibaren dakikadır; gece yarısını geçen vardiya 1440'ı aşar, dünden sarkan eksiye düşer.

export interface TimelineBar {
  shift: ShiftDto;
  start: number;
  end: number;
  position: string;
  color: string | null;
}

export interface TimelineRow {
  key: string;
  name: string | null; // null = açık vardiya
  bars: TimelineBar[];
}

export interface DayTimeline {
  from: number;
  to: number;
  rows: TimelineRow[];
}

/** "yyyy-mm-ddTHH:mm…" duvar saati → bugünün başından dakika. */
export function minuteOfDay(iso: string, todayIso: string): number {
  return (Date.parse(`${iso.slice(0, 16)}:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 60_000;
}

/** Bugün başlayanlar ve dünden sarkıp hâlâ süren vardiyalar; açıklar üstte, sonra görev sırası ve başlama saati. */
export function buildDayTimeline({ shifts, staff, positions, today, now }: {
  shifts: ShiftDto[];
  staff: StaffDto[];
  positions: PositionDto[];
  today: string;
  now: number;
}): DayTimeline | null {
  const nameOf = new Map(staff.map((m) => [m.id, m.fullName]));
  const order = new Map(positions.map((p, i) => [p.id, i]));
  const byId = new Map(positions.map((p) => [p.id, p]));

  const timed = shifts
    .map((shift) => ({ shift, start: minuteOfDay(shift.startTime, today), end: minuteOfDay(shift.endTime, today) }))
    .filter((b) => b.end > b.start && b.start < 1440 && (b.start >= 0 || b.end > now));
  if (timed.length === 0) return null;

  const from = Math.floor(Math.max(0, Math.min(...timed.map((b) => b.start))) / 60) * 60;
  const to = Math.ceil(Math.max(...timed.map((b) => b.end)) / 60) * 60;

  const bars: TimelineBar[] = timed.map((b) => ({
    ...b,
    position: byId.get(b.shift.positionId)?.name ?? b.shift.positionName,
    color: byId.get(b.shift.positionId)?.colorCode ?? b.shift.positionColor,
  }));
  const rank = (b: TimelineBar) => (b.shift.userId ? (order.get(b.shift.positionId) ?? positions.length) : -1);
  bars.sort((a, b) => rank(a) - rank(b) || a.start - b.start || (a.shift.userFullName ?? "").localeCompare(b.shift.userFullName ?? "", "tr"));

  const rows: TimelineRow[] = [];
  for (const bar of bars) {
    const { userId, id, userFullName } = bar.shift;
    const row = userId ? rows.find((r) => r.bars[0].shift.userId === userId) : undefined; // bölünmüş vardiya tek satır
    if (row) row.bars.push(bar);
    else rows.push({ key: id, name: userId ? (nameOf.get(userId) ?? userFullName ?? "İsimsiz") : null, bars: [bar] });
  }
  return { from, to, rows };
}

/** Saat etiketleri; "şu an" etiketinin üstüne binecek olanlar atlanır. */
export function timelineTicks(from: number, to: number, stepHours: number, now: number, gap: number): number[] {
  const ticks: number[] = [];
  for (let m = from; m <= to; m += stepHours * 60) {
    const hidden = now >= from && now <= to && Math.abs(m - now) / (to - from) < gap;
    if (!hidden) ticks.push(m);
  }
  return ticks;
}

export interface DayStatus {
  title: string;
  /** Sıradaki giriş ya da çıkış; gün bittiyse yok. */
  next: { at: number; text: string } | null;
}

/** Ekibin gördüğü plan ile taslaklar ayrı satırlarda; ikisi aynı saat aralığını paylaşır. */
export function splitDay(input: Parameters<typeof buildDayTimeline>[0]): { from: number; to: number; rows: TimelineRow[]; drafts: TimelineRow[] } | null {
  const isDraft = (s: ShiftDto) => s.status === ShiftStatus.Draft;
  const live = buildDayTimeline({ ...input, shifts: input.shifts.filter((s) => !isDraft(s)) });
  const planned = buildDayTimeline({ ...input, shifts: input.shifts.filter(isDraft) });
  const both = [live, planned].filter((d) => d !== null);
  if (both.length === 0) return null;
  return {
    from: Math.min(...both.map((d) => d.from)),
    to: Math.max(...both.map((d) => d.to)),
    rows: live?.rows ?? [],
    drafts: planned?.rows ?? [],
  };
}

/** Şu an vardiyası sürenler, satır sırasıyla. */
export const workingNow = (rows: TimelineRow[], now: number): TimelineRow[] =>
  rows.filter((r) => r.name && r.bars.some((b) => b.start <= now && now < b.end));

const NAMES_SHOWN = 3;
const names = new Intl.ListFormat("tr", { type: "conjunction" });
const people = (list: string[]) => (list.length > NAMES_SHOWN ? `${list.length} kişi` : names.format(list));

/** Kartın başı: şu an kaç kişi vardiyada, sırada kim geliyor ve kim çıkıyor.
 *  absent: vardiyası sürdüğü hâlde giriş yapmamış satır; varsa başlık planı ve gerçek girişi ayrı söyler. */
export function timelineStatus(rows: TimelineRow[], now: number, absent?: (row: TimelineRow) => boolean): DayStatus {
  const shifts = rows.flatMap(({ key, name, bars }) => (name ? bars.map((b) => ({ key, name, start: b.start, end: b.end })) : []));
  const working = new Set(shifts.filter((s) => s.start <= now && now < s.end).map((s) => s.key)).size;
  const at = Math.min(...shifts.flatMap((s) => [s.start, s.end]).filter((m) => m > now));
  if (at === Infinity) return { title: shifts.length > 0 ? "Bugünün vardiyaları bitti" : "Bugün kimseye vardiya atanmadı", next: null };

  const arriving = shifts.filter((s) => s.start === at).map((s) => s.name);
  const leaving = shifts.filter((s) => s.end === at && !arriving.includes(s.name)).map((s) => s.name);
  const missing = absent ? workingNow(rows, now).filter(absent).length : 0;
  return {
    title: missing > 0 ? `${working} kişi planlı, ${working - missing} giriş` : working > 0 ? `Şu an ${working} kişi vardiyada` : "Şu an vardiyada kimse yok",
    next: { at, text: [arriving.length && `${people(arriving)} geliyor`, leaving.length && `${people(leaving)} çıkıyor`].filter(Boolean).join(", ") },
  };
}
