// Bordro dosyası: sunucu sözleşmesindeki şekiller ve ekranın saf kuralları.
import { addDaysIso } from "./date";

export const BASIS = { unset: 0, fullMonth: 1, workedDays: 2 } as const;

export const BASIS_LABEL = {
  [BASIS.fullMonth]: "Maaşlı: çalışmış say",
  [BASIS.workedDays]: "Gün kadar: gelmemiş say",
} as const;

export interface PayrollPerson {
  userId: string;
  name: string;
  position: string | null;
  code: string | null;
  workedDays: number;
  active: boolean; // false: ekipten ayrılmış
  endDate: string | null;
  suggestedEndDate: string | null;
  basis: number;
  blankDays: number;
  issues: string[]; // doluysa bu kişiyle dosya inmez
  uncertain: boolean; // saati kesin değil
}

export interface PayrollFileDto {
  month: string;
  ended: boolean;
  closed: boolean;
  people: PayrollPerson[];
  mappings: { id: string; name: string }[];
}

export interface PayrollColumn {
  index: number; // 0 = A
  letter: string;
  header: string | null;
  sample: string | null;
  suggestion: { field: string; sure: boolean } | null;
}

export type DayCodes = Record<DayCodeKey, string>;

export interface PayrollReadDto {
  kind: "xlsx" | "text";
  sheets: string[];
  sheet: string | null;
  headerRow: number;
  firstRow: number;
  columns: PayrollColumn[];
  mappingId: string | null;
  mappingName: string | null;
  dayCodes: Partial<DayCodes> | null;
  writeZeros: boolean;
  decimalSeparator: string;
  looksLike: "Luca" | "Mikro" | null;
}

export type CellValue = string | number | null;

export interface PayrollPreviewDto {
  columns: { index: number; letter: string; header: string | null; field: string }[];
  rows: {
    row: number;
    label: string | null;
    userId: string | null;
    name: string | null;
    nameDiffers: boolean; // name, dosyadaki addan gerçekten farklı
    note: string | null;
    suggestedCode: string | null;
    stale: boolean; // yazılmayacak satırda eski rakam var
    action: "clear" | "keep" | null;
    summary: { worked: number; leave: number; absent: number; overtime: number } | null;
    current: Record<string, CellValue>;
    values: Record<string, CellValue>; // yalnız yazılacak hücreler
  }[];
  // unassigned: satırı seçilmedi; false: dosyada satırı yok
  missingPeople: (PersonInfo & { userId: string; unassigned: boolean })[];
  monthMismatch: string | null; // dosyada başka ay yazıyor, örn. "Ekim 2026"
  warnings: string[];
  blockers: { text: string; userIds: string[]; kind: "end" | "uncertain" | "basis" | "start" | "mismatch" | "month" | "mapping" | "stale" }[];
  canDownload: boolean;
}

export interface PayrollOptions {
  month: string;
  branchId: string | null;
  sheet: string | null;
  headerRow: number;
  firstRow: number;
  columns: Record<string, string>;
  dayCodes: DayCodes | null;
  writeZeros: boolean;
  decimalSeparator: string;
  rows: Record<string, RowChoice>;
  exclude: string[];
}

// Satır kararı: kişiye yaz, eski rakamı boşalt ya da olduğu gibi bırak.
// Boş nesne "bu satıra yazma": satırda eski rakam varsa sunucu kararı yeniden sorar.
export type RowChoice = { userId: string } | { action: "clear" | "keep" } | Record<string, never>;

export type PersonInfo = { name: string; position: string | null; code: string | null; workedDays: number };

/** Aynı adlılar ayırt edilsin: "Gül Şimşek, Kasa, no 106, 26 gün". */
export const personLabel = (p: PersonInfo) =>
  [p.name, p.position, p.code && `no ${p.code}`, `${p.workedDays} gün`].filter(Boolean).join(", ");

/** "Kasım 2026" → "Kasım 2026'yı": ek yılın okunuşuna göre. */
export function pickedMonth(label: string): string {
  const year = Number(label.slice(-4));
  const ones = ["", "i", "yi", "ü", "ü", "i", "yı", "yi", "i", "u"];
  const tens = ["", "u", "yi", "u", "ı", "yi", "ı", "i", "i", "ı"];
  return `${label}'${year % 10 ? ones[year % 10] : tens[(year % 100) / 10] || "i"}`;
}

// ── "Buraya ne yazılsın" seçenekleri ──
export const DAY_FIELDS = Array.from({ length: 31 }, (_, i) => ({ value: `day:${i + 1}`, label: `${i + 1}. gün` }));

export const FIELD_GROUPS: { label: string; fields: { value: string; label: string }[] }[] = [
  {
    label: "Kişi",
    fields: [
      { value: "code", label: "Personel numarası" },
      { value: "name", label: "Ad soyad" },
      { value: "firstName", label: "Ad" },
      { value: "lastName", label: "Soyad" },
    ],
  },
  {
    label: "Günler",
    fields: [
      { value: "workedDays", label: "Çalışılan gün" },
      { value: "restDays", label: "Hafta tatili günü" },
      { value: "holidayDays", label: "Resmî tatil günü" },
      { value: "nationalDays", label: "Ulusal bayram günü" },
      { value: "religiousDays", label: "Dinî bayram günü" },
      { value: "annualDays", label: "Yıllık izin" },
      { value: "sickDays", label: "Rapor" },
      { value: "unpaidDays", label: "Ücretsiz izin" },
      { value: "excuseDays", label: "Mazeret izni" },
      { value: "absentDays", label: "Gelmediği gün" },
      { value: "offDays", label: "Çalışmadığı gün" },
      { value: "missingDays", label: "Eksik gün (gelmedi + çalışmadığı)" },
      { value: "holidayWorkedDays", label: "Tatilde çalışılan gün" },
      { value: "actualDays", label: "Fiili gün (yol, yemek)" },
    ],
  },
  {
    label: "Saatler",
    fields: [
      { value: "totalHours", label: "Toplam saat" },
      { value: "normalHours", label: "Normal saat" },
      { value: "overtimeHours", label: "Fazla mesai saati" },
    ],
  },
  {
    label: "Para",
    fields: [
      { value: "advance", label: "Avans" },
      { value: "deduction", label: "Kesinti" },
      { value: "bonus", label: "Ek ödeme" },
    ],
  },
  { label: "Ayın günleri", fields: DAY_FIELDS },
];

export const DAY_CODES = [
  ["worked", "Çalıştı"],
  ["rest", "Hafta tatili"],
  ["holiday", "Resmî tatil"],
  ["annual", "Yıllık izin"],
  ["sick", "Rapor"],
  ["excuse", "Mazeret"],
  ["unpaid", "Ücretsiz izin"],
  ["absent", "Gelmedi"],
  ["off", "Çalışmadı"],
  ["blank", "Kaydı yok, maaşlı"],
] as const;

export type DayCodeKey = (typeof DAY_CODES)[number][0];

export const dayOf = (field: string) => (field.startsWith("day:") ? Number(field.slice(4)) : null);

export const needsBasis = (p: PayrollPerson) => p.basis === BASIS.unset && p.blankDays > 0;

/** Dosyaya girecek kişilerden, önce çözülmesi gerekenler. Her kişi tek listede. */
export function peopleProblems(people: PayrollPerson[], exclude: string[]) {
  const inFile = people.filter((p) => !exclude.includes(p.userId));
  const uncertain = inFile.filter((p) => p.uncertain);
  const basis = inFile.filter((p) => !p.uncertain && needsBasis(p));
  const other = inFile.filter((p) => !p.uncertain && !needsBasis(p) && p.issues.length > 0);
  return { inFile, uncertain, basis, other, ready: uncertain.length + basis.length + other.length === 0 };
}

export type ColumnPick = { field: string; check: boolean }; // check: öneriden emin değiliz

export const initialPicks = (columns: PayrollColumn[]): Record<number, ColumnPick> =>
  Object.fromEntries(columns.map((c) => [c.index, { field: c.suggestion?.field ?? "", check: c.suggestion?.sure === false }]));

export const pickedColumns = (picks: Record<number, ColumnPick>): Record<string, string> =>
  Object.fromEntries(Object.entries(picks).filter(([, p]) => p.field).map(([i, p]) => [i, p.field]));

/** Arka arkaya gün sütunları (1, 2, 3…) tek satırda gösterilir. Emin olunmayan tek tek kalır. */
export function columnRows(columns: PayrollColumn[], picks: Record<number, ColumnPick>): PayrollColumn[][] {
  const rows: PayrollColumn[][] = [];
  for (const column of columns) {
    const last = rows.at(-1);
    const prev = last && picks[last[last.length - 1].index];
    const day = dayOf(picks[column.index]?.field ?? "");
    if (day && prev && !prev.check && !picks[column.index].check && dayOf(prev.field) === day - 1) last!.push(column);
    else rows.push([column]);
  }
  return rows;
}

// Kişiyi bulduran sütunlar tek olur; öbür alanlar birden çok sütuna yazılabilir.
export const IDENTITY = ["code", "name", "firstName", "lastName"];

export const missingDayCodes = (picks: Record<number, ColumnPick>, dayCodes: Partial<DayCodes>) =>
  Object.values(pickedColumns(picks)).some((f) => dayOf(f)) && DAY_CODES.some(([key]) => !dayCodes[key]?.trim());

/** Önizlemeye geçmeden önce eksik olan, tek cümle. Sorun yoksa null. */
export function mappingProblem(picks: Record<number, ColumnPick>, dayCodes: Partial<DayCodes>): string | null {
  const fields = Object.values(pickedColumns(picks));
  if (!fields.some((f) => f === "code" || f === "name" || f === "firstName")) return "Hangi sütunda ad soyad ya da personel numarası olduğunu seç.";
  const twice = fields.find((f, i) => IDENTITY.includes(f) && fields.indexOf(f) !== i);
  if (twice) return `"${fieldLabel(twice)}" iki sütunda seçili. Birini "Dokunma" yap.`;
  if (fields.every((f) => IDENTITY.includes(f))) return "Doldurulacak en az bir sütun seç.";
  if (missingDayCodes(picks, dayCodes)) return "Gün harflerinin hepsini yaz. Harfleri müşavirine sorabilirsin.";
  return null;
}

export const fieldLabel = (field: string) => FIELD_GROUPS.flatMap((g) => g.fields).find((f) => f.value === field)?.label ?? field;

/** İndirilen dosyanın adı: özgün ad + "-dolu". */
export function filledName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)}-dolu${name.slice(dot)}` : `${name}-dolu`;
}

export const previousMonth = (today: string) => addDaysIso(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
