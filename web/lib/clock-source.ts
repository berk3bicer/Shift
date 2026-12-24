import { formatDuration } from "./format";
import type { TimeClockDto } from "./types";

// Puantajda "bu kod nereden geldi": giriş ve çıkış ayrı yollarla yapılmış olabilir.
function source(method: string, openedBy: string | null, own: boolean): string {
  switch (method) {
    case "Screen": return "Şube ekranı";
    case "QR": return own ? "Kendi açtığı kod" : openedBy ? `Kodu açan: ${openedBy}` : "QR";
    case "Manual": return "Uygulama";
    case "Request": return "Kod okutulmadı";
    case "Added": return "Elle eklendi";
    default: return method;
  }
}

export function clockSource(c: Pick<TimeClockDto, "userId" | "method" | "codeUserId" | "codeUserName" | "checkOutMethod" | "checkOutCodeUserId" | "checkOutCodeUserName">): string {
  const entry = source(c.method, c.codeUserName, c.codeUserId === c.userId);
  if (!c.checkOutMethod) return entry;
  const exit = source(c.checkOutMethod, c.checkOutCodeUserName, c.checkOutCodeUserId === c.userId);
  return entry === exit ? entry : `Giriş: ${entry}, çıkış: ${exit}`;
}

type LateLeave = Pick<TimeClockDto, "checkOutTime" | "lateLeaveFrom" | "lateLeaveApproved" | "lateLeaveNote">;

// Ekranda saat:dakika yazar; saniyeler farkı bir dakika oynatmasın diye aşağı yuvarlanır.
const minutesBetween = (from: string, to: string) => Math.floor((Date.parse(to) - Date.parse(from)) / 60_000);

/** Vardiyasından kaç dakika geç çıktı. Geç çıkış kuralı işlemediyse null. */
export const lateLeaveMinutes = (c: LateLeave) => (c.lateLeaveFrom && c.checkOutTime ? minutesBetween(c.lateLeaveFrom, c.checkOutTime) : null);

export const isLateLeavePending = (c: LateLeave) => lateLeaveMinutes(c) !== null && c.lateLeaveApproved === null;

/** Kod okutulmadan yapılmış ya da geç çıkılmış, karar bekliyor. */
export const isPendingClock = (c: LateLeave & Pick<TimeClockDto, "checkInPending" | "checkOutPending">) =>
  c.checkInPending || c.checkOutPending || isLateLeavePending(c);

/** Personele: ücretine girmeyen vardiya sonrası süre. Girdiyse ya da yoksa null. */
export function lateLeaveText(c: LateLeave): string | null {
  const minutes = lateLeaveMinutes(c);
  if (minutes === null || c.lateLeaveApproved) return null;
  return c.lateLeaveApproved === null ? waitingText(minutes) : `${extraTime(minutes)} ücretine eklenmedi: ${c.lateLeaveNote}`;
}

// Bölünmez boşluk: dar ekranda "1 sa 27" ile "dk" ayrı satırlara düşmesin.
const extraTime = (minutes: number) => `Vardiyandan sonraki ${formatDuration(minutes).replaceAll(" ", "\u00a0")}`;

export const waitingText = (minutes: number) => `${extraTime(minutes)} yönetici onayı bekliyor`;

/** İstenen saat vardiyaya göre nerede: "vardiyasından 2 dk önce". Vardiyası yoksa söyler. */
export function againstShift(at: string, planned: string | null, leaving: boolean): string {
  if (!planned) return "vardiyası yok";
  const minutes = minutesBetween(planned, at);
  if (minutes === 0) return leaving ? "tam vardiya bitiminde" : "tam vardiya saatinde";
  return `${leaving ? "vardiya bitiminden" : "vardiyasından"} ${formatDuration(Math.abs(minutes))} ${minutes < 0 ? "önce" : "sonra"}`;
}
