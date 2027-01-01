// Cetvel, izin bakiyesi ve kapanış adımlarının metinleri.
import { formatDayShort } from "./date";
import { formatNumber } from "./format";
import { TimesheetFlag, TimesheetState, type TimesheetApprovalDto, type TimesheetCellDto, type TimesheetDto, type TimesheetOpenDto, type TimeOffPreviewDto } from "./types";
import { LEAVE_LETTER, TIMESHEET_STATE } from "./status";

/** "12 Mart'ta" · "1 Aralık'ta" · "3 Eylül'de" */
const LOCATIVE = ["ta", "ta", "ta", "da", "ta", "da", "da", "ta", "de", "de", "da", "ta"];
export function onDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const month = new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", month: "long" }).format(new Date(Date.UTC(y, m - 1, d)));
  return `${d} ${month}'${LOCATIVE[m - 1]}`;
}

/** İşe giriş tarihinden bugüne: "2 yıl 4 aydır burada". */
export function serviceText(start: string, today: string): string {
  if (start > today) return `${onDay(start)} başlıyor`;
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const months = (ty - sy) * 12 + (tm - sm) - (td < sd ? 1 : 0);
  if (months < 1) return start.slice(0, 7) === today.slice(0, 7) ? "Bu ay başladı" : "1 aydan az süredir burada";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return `${rest} aydır burada`;
  return rest === 0 ? `${years} yıldır burada` : `${years} yıl ${rest} aydır burada`;
}

export const daysText = (days: number) => `${formatNumber(days).replace("-", "−")} gün`;

const firstName = (full: string) => full.trim().split(/\s+/)[0];
const list = (names: string[]) => (names.length < 3 ? names.join(" ve ") : `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}`);

/** Bekleyen yıllık izin talebinin altında: kaç gün düşer, ne kalır, o günlerde kim yok. short: hak yetmiyor. */
export function leaveDecision(p: TimeOffPreviewDto, calendarDays?: number): { text: string; short: boolean } {
  const after = p.remainingAfter;
  const short = after !== null && after < 0;
  const parts = [
    after === null
      ? `${daysText(p.days)} düşer.`
      : short
        ? `${daysText(p.days)} düşer, ${formatNumber(-after)} günü eksik kalır.`
        : after === 0
        ? `${daysText(p.days)} düşer, kalan izni biter.`
        : `${daysText(p.days)} düşer, ${formatNumber(after)} günü kalır.`,
  ];
  // İstenen gün ile düşen gün farklıysa nedeni yazılır ("2 gün" istenip "1 gün düşer" kafa karıştırmasın).
  const skipped = (calendarDays ?? p.days) - p.days;
  if (skipped > 0) parts.push(`${daysText(skipped)} hafta tatili ya da resmî tatil olduğu için sayılmaz.`);
  const others = [...new Set((p.sameDays ?? []).map((s) => firstName(s.fullName)))];
  const shifts = p.shiftCount ? `${p.shiftCount} vardiyası yayında` : "";
  if (others.length > 0) parts.push(`Aynı günlerde ${list(others)} izinli${shifts ? `, ${shifts}` : ""}.`);
  else if (shifts) parts.push(`Aynı günlerde ${shifts}.`);
  return { text: parts.join(" "), short };
}

// 8.5 → "8,50". Toplam sütunuyla aynı birim: göz satırı toplayabilsin.
const cellHours = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type CellMark = { text: string; kind: "empty" | "hours" | "leave" | "absent" | "missing" | "pending" };

/** Cetvel hücresinde yazan. Boş gün boş kalır. */
export function cellMark(c: TimesheetCellDto): CellMark {
  if (c.flag === TimesheetFlag.MissingOut) return { text: "?", kind: "missing" };
  if (c.flag === TimesheetFlag.Pending) return { text: c.minutes > 0 ? `${cellHours.format(c.hours)}*` : "?", kind: "pending" };
  if (c.minutes > 0) return { text: cellHours.format(c.hours), kind: "hours" };
  if (c.leave !== null) return { text: LEAVE_LETTER[c.leave] ?? "", kind: "leave" };
  if (c.away) return { text: "İ", kind: "leave" };
  if (c.flag === TimesheetFlag.Absent) return { text: "D", kind: "absent" };
  return { text: "", kind: "empty" };
}

const RANK: Partial<Record<TimesheetFlag, number>> = { [TimesheetFlag.MissingOut]: 0, [TimesheetFlag.Pending]: 1, [TimesheetFlag.Disputed]: 2 };
const rank = (o: TimesheetOpenDto) => RANK[o.flag] ?? 3;

/** İnceleme listesi, önem sırasıyla. Aynı kişi ve günün açık kayıtları tek satırdır (eksik çıkış önde); farklı türler ayrı kalır. */
export function openRows(open: TimesheetOpenDto[]): TimesheetOpenDto[] {
  const rows = new Map<string, TimesheetOpenDto>();
  for (const o of [...open].sort((a, b) => rank(a) - rank(b))) {
    const kind = rank(o) < 2 ? "record" : o.flag === TimesheetFlag.MissedShift ? `${o.flag}|${o.checkIn}` : o.flag;
    const key = `${o.userId}|${o.date}|${kind}`;
    if (!rows.has(key)) rows.set(key, o);
  }
  return [...rows.values()];
}

/** Cetvelin açıklaması: yalnız bakanın görebileceği kodlar anlatılır. */
export function legendText({ seesLeaveType, seesSick, people }: Pick<TimesheetDto, "seesLeaveType" | "seesSick" | "people">): string {
  const codes = [
    seesLeaveType && "Yİ: yıllık izin, Üİ: ücretsiz izin",
    seesSick && "R: rapor",
    seesLeaveType && "M: mazeret",
    people.some((p) => p.cells.some((c) => c.away)) && "İ: izinli",
    "D: gelmedi, *: onay bekleyen kayıt var, ?: çıkışı eksik ya da onaysız, •: resmî tatil.",
  ].filter(Boolean).join(", ");
  const days = seesLeaveType ? " İzin gün sayıları takvim günüdür; izin bakiyesinden düşen gün farklı olabilir." : "";
  return `Günler saat olarak yazılır (8,50 = 8 saat 30 dakika). Kaydedilen molalar düşülür; otomatik mola yalnız Ayarlar'da açıksa düşülür. ${codes}${days}`;
}

/** "Onayladı · 2 Ara" */
export function approvalText(a: TimesheetApprovalDto): string {
  const label = TIMESHEET_STATE[a.state]?.label ?? "";
  return a.state === TimesheetState.Approved && a.respondedAt ? `${label} · ${formatDayShort(istanbulDay(a.respondedAt))}` : label;
}

// respondedAt gerçek bir andır: günü İstanbul'a göre alınır.
const istanbulDay = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
