import { isPendingClock } from "./clock-source";
import { formatTime } from "./date";
import { formatDuration } from "./format";
import { ShiftStatus, type BreakDeduction, type ClockBreakDto, type ScanResultDto, type TimeClockDto } from "./types";

// Personelin ekranı ile yöneticinin kendi düğmeleri aynı kuralı buradan okur.
export type ClockState = "out" | "in" | "asking" | "break";
export type ClockAction = "in" | "out" | "breakStart" | "breakEnd" | "cancel";

/** Bekleyen istek ya da süren mola. */
export const currentBreak = (record: TimeClockDto | null | undefined) =>
  record?.breaks.find((b) => !b.rejected && !b.endTime) ?? null;

export function clockState(open: TimeClockDto | null | undefined): ClockState {
  if (!open) return "out";
  const rest = currentBreak(open);
  return !rest ? "in" : rest.waiting ? "asking" : "break";
}

/** "Düğmeler" modunun düğmeleri, sırasıyla. Mola kaydı kapatılsa da süren molanın dönüşü kalır. */
export function buttonsFor(state: ClockState, trackBreaks: boolean): ClockAction[] {
  switch (state) {
    case "out": return ["in"];
    case "in": return trackBreaks ? ["breakStart", "out"] : ["out"];
    case "asking": return ["cancel", "out"];
    case "break": return ["breakEnd", "out"];
  }
}

export function qrLabel(state: ClockState, trackBreaks: boolean, requireQr: boolean): string {
  if (!requireQr) return "QR okut";
  if (state === "out") return "QR okutup giriş yap";
  if (state === "break") return "QR okutup moladan dön";
  return state === "in" && !trackBreaks ? "QR okutup çıkış yap" : "QR okut";
}

/** Düğmeyle yapılan onaya gider; basmadan önce ne olacağı söylenir. Söylenecek yoksa null. */
export function approvalNote(actions: ClockAction[], needsApproval: boolean, breakNeedsApproval: boolean): string | null {
  const asks = breakNeedsApproval && actions.includes("breakStart") ? "Molan, yöneticin onaylayınca başlar." : null;
  const time = !needsApproval ? null : `${actions.includes("breakStart") ? "Çıkışta bastığın" : "Bastığın"} saat yazılır, yöneticin onaylar.`;
  return [asks, time].filter(Boolean).join(" ") || null;
}

export const deductionHint = (d: BreakDeduction) =>
  d === 0 ? "Çalışma saatinden düşmez" : d === 1 ? "Çalışma saatinden düşer" : "Süreyi aşarsan aşan kısım düşer";

/** Süre dolduktan sonra: "Süren doldu" ve dakika dolunca kaç dakika geçtiği. */
export const overText = (seconds: number) => (seconds < 60 ? "Süren doldu" : `Süren doldu, ${formatDuration(Math.floor(seconds / 60))} geçti`);

/** Puantajda süren mola: "Molada, 12 dk kaldı" / "Molada, 3 dk geçti". now: duvar saati. */
export function restingText(b: ClockBreakDto, now: string): string {
  const left = b.plannedMinutes - Math.floor((Date.parse(now.slice(0, 16)) - Date.parse(b.startTime!.slice(0, 16))) / 60_000);
  return left > 0 ? `Molada, ${formatDuration(left)} kaldı` : left === 0 ? "Molada, süresi doldu" : `Molada, ${formatDuration(-left)} geçti`;
}

/** Dönüşte: süresini aştıysa "15 dk'lık mola 25 dk sürdü". */
export function tookText(b: ClockBreakDto): string {
  const took = breakMinutesOf(b);
  return took > b.plannedMinutes ? `${b.plannedMinutes} dk'lık mola ${formatDuration(took)} sürdü` : `${formatDuration(took)} sürdü`;
}

export const breakMinutesOf = (b: ClockBreakDto) =>
  // Ekranda saatler dakikaya kadar yazılır; süre de aynı dakikalardan çıkar (18:00–19:22 = 82 dk, saniyeler eksiltmez).
  b.startTime && b.endTime ? Math.max(0, (Date.parse(`${b.endTime.slice(0, 16)}Z`) - Date.parse(`${b.startTime.slice(0, 16)}Z`)) / 60_000) : 0;

/** Başlamış molalar, saat sırasıyla (bekleyen istek ve reddedilen görünmez). */
export const startedBreaks = (record: Pick<TimeClockDto, "breaks">) =>
  record.breaks.filter((b) => !b.rejected && b.startTime).sort((a, b) => a.startTime!.localeCompare(b.startTime!));

/** "Kısa mola 13:05–13:20, 15 dk, düşülmedi". open: kişi hâlâ içeride; kesinti çıkışta hesaplanır, o ana kadar türün kuralı yazılır. */
export function breakLine(b: ClockBreakDto, open = false): string {
  if (!b.endTime) return `${b.typeName} ${formatTime(b.startTime!)}, sürüyor`;
  const minutes = breakMinutesOf(b);
  const due = b.deduction === 1 ? minutes : b.deduction === 2 ? Math.max(0, minutes - b.plannedMinutes) : 0;
  const effect = open ? (due > 0 ? `${formatDuration(due)} düşecek` : "düşülmeyecek")
    : b.deductedMinutes > 0 ? `${formatDuration(b.deductedMinutes)} düşüldü` : "düşülmedi";
  return `${b.typeName} ${formatTime(b.startTime!)}–${formatTime(b.endTime)}, ${formatDuration(minutes)}, ${effect}`;
}

const requestedAt = (b: ClockBreakDto) => b.requestedAt ?? b.startTime ?? "";

/** Bugünün en son mola isteği reddedildiyse o; sonraki istekte kalkar. dismissed: kişi sonraki isteğinden
 *  vazgeçtiyse (istek silinir) eski ret yeniden çıkmasın diye o an sakladıklarımız. */
export function lastRejected(records: TimeClockDto[], today: string, dismissed: readonly string[] = []): ClockBreakDto | null {
  const last = records.flatMap((r) => r.breaks).sort((a, b) => requestedAt(a).localeCompare(requestedAt(b))).at(-1);
  return last?.rejected && requestedAt(last).slice(0, 10) === today && !dismissed.includes(last.id) ? last : null;
}

export const rejectedIds = (records: TimeClockDto[]) => records.flatMap((r) => r.breaks).filter((b) => b.rejected).map((b) => b.id);

export function rejectedText(b: ClockBreakDto): string {
  const at = b.requestedAt ? `${atTime(b.requestedAt)}ki isteğin onaylanmadı` : "Mola isteğin onaylanmadı";
  return b.rejectNote ? `${at}: ${b.rejectNote}` : `${at}.`;
}

/** Okutma bileti tükendiyse seçim artık gönderilemez; kod yeniden okutulur. */
export const isExpiredScan = (message: string | null) => !!message?.startsWith("Süre doldu");

/** "13:05'te", "13:06'da": saatin okunuşuna göre bulunma eki. */
export function atTime(iso: string): string {
  const time = formatTime(iso);
  const [hour, minute] = time.split(":").map(Number);
  const n = minute || hour;
  // sıfır(da) bir(de) iki(de) üç(te) dört(te) beş(te) altı(da) yedi(de) sekiz(de) dokuz(da)
  const ONES = ["da", "de", "de", "te", "te", "te", "da", "de", "de", "da"];
  const TENS: Record<number, string> = { 10: "da", 20: "de", 30: "da", 40: "ta", 50: "de" };
  return `${time}'${n === 0 ? "da" : n % 10 ? ONES[n % 10] : TENS[n]}`;
}

/** Düğmeyle mi, kod okutulmadan mı yapıldı. */
export const codelessLabel = (method: string | null) => (method === "Manual" ? "Düğmeyle" : method === "Offline" ? "İnternet yokken, kod okutulmadı" : method === "OfflineQr" ? "İnternet yokken kod okutuldu" : "Kod okutulmadı");

export type PendingItem =
  // Kişi bekliyor: molaya çıkmak istiyor. nth: bugünkü kaçıncı molası, total: bugün yaptığı mola (dk).
  | { kind: "ask"; key: string; clock: TimeClockDto; rest: ClockBreakDto; nth: number; total: number }
  // Giriş, çıkış ya da geç çıkış. rest: aynı onayla geçen, çıkışla kapanmış mola.
  | { kind: "clock"; key: string; clock: TimeClockDto; rest: ClockBreakDto | null }
  // Moladan dönüş. forgot: dönüş yazılmamış, mola çıkışla kapanmış.
  | { kind: "back"; key: string; clock: TimeClockDto; rest: ClockBreakDto; forgot: boolean };

/** Karar bekleyenler: önce mola istekleri (en eski üstte), sonra diğerleri (yeni üstte). */
export function pendingItems(clocks: TimeClockDto[]): PendingItem[] {
  const asks: Extract<PendingItem, { kind: "ask" }>[] = [];
  const rest: PendingItem[] = [];
  for (const c of clocks) {
    if (c.rejected) continue;
    const forgot = (b: ClockBreakDto) => b.endPending && !!b.endTime && b.endTime === c.checkOutTime;
    // Çıkışı da onay bekliyorsa tek satır, tek karar.
    const merged = c.checkOutPending ? (c.breaks.find(forgot) ?? null) : null;
    if (isPendingClock(c))
      rest.push({ kind: "clock", key: `${c.id}-${c.checkInPending}-${c.checkOutPending}-${c.lateLeaveFrom !== null && c.lateLeaveApproved === null}`, clock: c, rest: merged });
    for (const b of c.breaks) {
      if (b.waiting) {
        const same = clocks
          .filter((o) => o.userId === c.userId && !o.rejected && o.checkInTime.slice(0, 10) === c.checkInTime.slice(0, 10))
          .flatMap((o) => o.breaks.filter((x) => !x.rejected));
        asks.push({ kind: "ask", key: `ask-${b.id}`, clock: c, rest: b, nth: same.length, total: same.reduce((sum, x) => sum + breakMinutesOf(x), 0) });
      } else if (b.endPending && b !== merged) rest.push({ kind: "back", key: `back-${b.id}`, clock: c, rest: b, forgot: forgot(b) });
    }
  }
  asks.sort((a, b) => (a.rest.requestedAt ?? "").localeCompare(b.rest.requestedAt ?? ""));
  rest.sort((a, b) => b.clock.checkInTime.localeCompare(a.clock.checkInTime));
  return [...asks, ...rest];
}

/** "Hepsini onayla" yalnız sıradan giriş, çıkış ve mola dönüşünü kapsar. */
export function bulkApprovable(item: PendingItem): boolean {
  if (item.kind === "back") return !item.forgot;
  if (item.kind === "ask") return false;
  const c = item.clock;
  const lateLeave = c.lateLeaveFrom !== null && c.lateLeaveApproved === null;
  return (c.checkInPending || c.checkOutPending) && !lateLeave && !item.rest;
}

export function scanNotice(r: Pick<ScanResultDto, "action" | "breakMinutes">): string {
  switch (r.action) {
    case "in": return "Giriş yapıldı";
    case "out": return "Çıkış yapıldı";
    case "break": return "Mola başladı";
    case "back": return r.breakMinutes === null ? "Moladan döndün" : `Moladan döndün, ${formatDuration(r.breakMinutes)} sürdü`;
    default: return "";
  }
}

// Sunucu "son görülme"yi beş dakikada bir yazar; bu kadar süredir ses yoksa ekran kapalıdır.
const SCREEN_SILENT_MS = 15 * 60_000;

/**
 * Yayınlanmış bir vardiya sürerken şubedeki ekranların hiçbiri kod göstermiyor mu?
 * Ekran hiç kurulmadıysa bu ayrı bir uyarıdır (Puantaj'da), burada false döner.
 * nowWall: duvar saati (vardiyalarla aynı), nowMs: gerçek an (lastSeenAt ile aynı).
 */
export function screensSilent(
  screens: { lastSeenAt: string | null }[],
  shifts: { userId: string | null; status: number; startTime: string; endTime: string }[],
  nowWall: string,
  nowMs: number = Date.now(),
): boolean {
  const at = Date.parse(nowWall);
  const working = shifts.some((s) => s.userId && s.status === ShiftStatus.Published && Date.parse(s.startTime) <= at && Date.parse(s.endTime) > at);
  return working && screens.length > 0 && screens.every((s) => !s.lastSeenAt || nowMs - Date.parse(s.lastSeenAt) > SCREEN_SILENT_MS);
}
