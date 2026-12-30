// Bordro satırları, pusula ve günlük döküm: Bordro ekranı ile yazdırma sayfası aynı kaynağı okur.
import { formatDayLong, formatTime } from "./date";
import { grossParts, itemsNet, payable, slipLines, type SlipLine } from "./pay";
import {
  HolidayKind, PayStatus, TimeOffType, TimesheetFlag,
  type OvertimeRecordDto, type OvertimeSummaryDto, type PayItemDto, type PayItemsDto, type StaffDto, type TimesheetCellDto, type TimesheetDto,
} from "./types";

// Pusulaya yazılan rakamlar: kapanan ayda donmuş kayıt, açık ayda canlı özet.
export type Figures = Pick<
  OvertimeSummaryDto,
  | "totalHours" | "normalHours" | "overtimeHours" | "appliedHourlyRate" | "overtimeMultiplier"
  | "nightPremium" | "weekendPremium" | "holidayPremium" | "grossAmount"
>;

export type Slip = {
  userId: string;
  name: string;
  lines: SlipLine[];
  rate: number | null;
  gross: number | null;
  payable: number | null;
  items: PayItemDto[];
  paidLeaveDays: number;
  locked: boolean;
};

export function payrollRows({
  staff,
  records,
  summaries,
  summaryMonth,
  month,
  payData,
}: {
  staff: StaffDto[];
  records: OvertimeRecordDto[];
  summaries: OvertimeSummaryDto[];
  summaryMonth: string;
  /** Ekranda seçili ay; özet ve kalemler yalnız summaryMonth için geçerli. */
  month: string; // yyyy-MM
  payData: PayItemsDto | null; // alınamadıysa null: ödenecek yazılmaz
}) {
  const periodStart = `${month}-01`;
  // Personeli dönemin gerçek kaydıyla eşle. Backend periodStart "2026-06-01" döner; date-only karşılaştır.
  return staff.map((s) => {
    const record = records.find((r) => r.userId === s.id && r.periodStart === periodStart);
    // Onaylanan ayda donmuş kayıt, onaylanmayan ayda puantajdan canlı hesap gösterilir
    // (kilidi açılmış kayıttaki eski rakam değil: onaylanınca zaten yeniden hesaplanır).
    const live = month === summaryMonth ? summaries.find((x) => x.userId === s.id) : undefined;
    const figures: Figures | null = record?.isLocked ? record : (live ?? record ?? null);
    const locked = !!record?.isLocked;
    const pay = month === summaryMonth ? payData : null;
    const items = pay?.items.filter((i) => i.userId === s.id && i.status === PayStatus.Active && i.month === periodStart) ?? [];
    const gross = figures?.grossAmount ?? null;
    // Kapanan ayın rakamı sunucudan; açık ayda brüt + geçerli kalemler.
    const due = locked ? (record.payable ?? null) : pay ? payable(gross, items) : null;
    const net = locked ? { plus: record.bonus ?? 0, minus: (record.advance ?? 0) + (record.deduction ?? 0) } : itemsNet(items);
    const paidLeaveDays = pay?.paidLeaves.find((l) => l.userId === s.id)?.days ?? 0;
    return { staff: s, record: record || null, figures, items, due, net, paidLeaveDays };
    // Bilgileri silinen kişi yalnız kaydı olan ya da silindiği dönemden önceki aylarda görünür.
  }).filter(({ staff: s, record }) => record || !s.erasedAt || s.erasedAt.slice(0, 10) >= periodStart);
}

export type PayrollRow = ReturnType<typeof payrollRows>[number];

export function slipOf(row: PayrollRow): Slip {
  const f = row.figures;
  const hours = {
    normalHours: f?.normalHours ?? 0,
    overtimeHours: f?.overtimeHours ?? 0,
    rate: f?.appliedHourlyRate ?? null,
    multiplier: f?.overtimeMultiplier ?? null,
  };
  const gross = f?.grossAmount ?? null;
  const parts = f && gross !== null ? grossParts(hours, { night: f.nightPremium, weekend: f.weekendPremium, holiday: f.holidayPremium }, gross) : null;
  return {
    userId: row.staff.id,
    name: row.staff.fullName,
    lines: f ? slipLines(hours, parts) : [],
    rate: hours.rate,
    gross,
    payable: row.due,
    items: row.items,
    paidLeaveDays: row.paidLeaveDays,
    locked: !!row.record?.isLocked,
  };
}

/** Toplu yazdırmada o ay saati ve kalemi olmayan atlanır. */
export const hasSlip = (row: PayrollRow) => (row.figures?.totalHours ?? 0) > 0 || row.items.length > 0;

// ── Günlük döküm ──

const LEAVE_NOTE: Record<number, string> = {
  [TimeOffType.Annual]: "Yıllık izin",
  [TimeOffType.Unpaid]: "Ücretsiz izin",
  [TimeOffType.Sick]: "Rapor",
  [TimeOffType.Excuse]: "Mazeret izni",
};

export type DayContext = {
  holiday: HolidayKind;
  today: string; // yyyy-MM-dd
  restDay: number | null; // 0=Pazar..6, null=değişken
  startDate: string | null; // işe giriş
  endDate: string | null; // işten çıkış
};

/** Günün açıklaması. Gelecek günler ve (kaydı yoksa) işe girmeden önce / ayrıldıktan sonrası boş. */
export function dayNote(cell: TimesheetCellDto, { holiday, today, restDay, startDate, endDate }: DayContext): string {
  const date = cell.date.slice(0, 10);
  if (date > today) return "";
  const empty = cell.firstIn === null && cell.minutes === 0;
  if (empty && ((startDate !== null && date < startDate.slice(0, 10)) || (endDate !== null && date > endDate.slice(0, 10)))) return "";
  const notes: string[] = [];
  if (holiday === HolidayKind.Full) notes.push("Resmî tatil");
  if (holiday === HolidayKind.Half) notes.push("Yarım gün resmî tatil");
  if (cell.leave !== null) notes.push(LEAVE_NOTE[cell.leave] ?? "İzin");
  if (cell.away) notes.push("İzinli");
  if (cell.flag === TimesheetFlag.Absent) notes.push("Gelmedi");
  if (cell.flag === TimesheetFlag.MissingOut) notes.push("Çıkış girilmemiş");
  if (cell.flag === TimesheetFlag.Pending) notes.push("Onay bekliyor");
  if (empty && cell.leave === null && !cell.away && cell.flag !== TimesheetFlag.Absent && new Date(`${date}T00:00:00Z`).getUTCDay() === restDay)
    notes.push("Hafta tatili");
  if (empty && notes.length === 0 && date < today) notes.push("Kayıt yok");
  return notes.join(", ");
}

/** Bir kişinin ay dökümü ve toplamları. */
export function dayRows(data: Pick<TimesheetDto, "days">, person: TimesheetDto["people"][number], today: string) {
  const rows = person.cells.map((c, i) => {
    const future = c.date.slice(0, 10) > today;
    return {
      date: c.date,
      label: formatDayLong(c.date),
      in: !future && c.firstIn ? formatTime(c.firstIn) : "",
      out: !future && c.lastOut && c.flag !== TimesheetFlag.MissingOut ? formatTime(c.lastOut) : "",
      breakMinutes: future ? 0 : c.breakMinutes,
      hours: future ? 0 : c.hours,
      note: dayNote(c, {
        holiday: data.days[i]?.holiday ?? HolidayKind.None,
        today,
        restDay: person.weeklyRestDay,
        startDate: person.employmentStartDate,
        endDate: person.employmentEndDate,
      }),
    };
  });
  const hours = rows.reduce((sum, r) => sum + Math.round(r.hours * 100), 0) / 100;
  return { rows, hours, breakMinutes: rows.reduce((sum, r) => sum + r.breakMinutes, 0) };
}

/** Günlerin toplamı ay toplamını tutmuyorsa (ör. kapanan ayda kayıt sonradan değişti) uyarılır. */
export const daysDiffer = (days: number, total: number) => Math.abs(Math.round(days * 100) - Math.round(total * 100)) > 1;
