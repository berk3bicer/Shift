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

/** Kod okutulmadan yapılmış, karar bekliyor. */
export const isPendingClock = (c: Pick<TimeClockDto, "checkInPending" | "checkOutPending">) => c.checkInPending || c.checkOutPending;

/** İstenen saat vardiyaya göre nerede: "vardiyasından 2 dk önce". Vardiyası yoksa söyler. */
export function againstShift(at: string, planned: string | null, leaving: boolean): string {
  if (!planned) return "vardiyası yok";
  const minutes = Math.round((Date.parse(at) - Date.parse(planned)) / 60_000);
  if (minutes === 0) return leaving ? "tam vardiya bitiminde" : "tam vardiya saatinde";
  return `${leaving ? "vardiya bitiminden" : "vardiyasından"} ${formatDuration(Math.abs(minutes))} ${minutes < 0 ? "önce" : "sonra"}`;
}
