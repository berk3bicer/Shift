// Tarih yardımcıları. Backend saatleri "duvar saati" gibi saklıyor (UTC bileşeni =
// gösterilecek saat). TZ yorumundan kaçınmak için saat/tarih kısımlarını ISO string'den
// DOĞRUDAN okuyoruz — yerel saat dilimi grid'i kaydırmasın.

const DAY_NAMES_TR = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

// yyyy-mm-dd (UTC tabanlı).
function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Verilen tarihin içinde bulunduğu haftanın PAZARTESİ'si (yyyy-mm-dd). Backend de
// haftayı Pazartesi'den başlatıyor (GetWeekStart).
export function mondayOf(d: Date): string {
  const day = d.getUTCDay(); // 0=Paz..6=Cmt
  const sinceMonday = (day + 6) % 7;
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - sinceMonday),
  );
  return isoDate(monday);
}

export function addDaysIso(dateIso: string, n: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  return isoDate(new Date(Date.UTC(y, m - 1, d + n)));
}

// Haftalık çekim aralığı: [Pazartesi 00:00, ertesi Pazartesi 00:00). Backend bu pencereyle
// kesişen vardiyaları döndürür.
export function rangeForWeek(weekStartIso: string) {
  return {
    startIso: `${weekStartIso}T00:00:00.000Z`,
    endIso: `${addDaysIso(weekStartIso, 7)}T00:00:00.000Z`,
  };
}

// Haftanın 7 günü (Pzt..Paz) için { iso, label } üretir.
export function weekDays(weekStartIso: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysIso(weekStartIso, i);
    const dayNum = iso.slice(8, 10);
    const monthNum = iso.slice(5, 7);
    return { iso, name: DAY_NAMES_TR[i], label: `${dayNum}.${monthNum}` };
  });
}

// ISO'dan duvar-saati HH:mm (TZ yorumsuz, string'den).
export function formatTime(iso: string): string {
  const m = iso.match(/T(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : iso;
}

// Vardiyanın düştüğü gün (yyyy-mm-dd) — startTime'ın tarih kısmı.
export function shiftDay(iso: string): string {
  return iso.slice(0, 10);
}

// İki gün (yyyy-mm-dd) arası fark (gün). Sürükleyince kaç gün kayacağını verir.
export function dayDeltaDays(fromDayIso: string, toDayIso: string): number {
  const [fy, fm, fd] = fromDayIso.split("-").map(Number);
  const [ty, tm, td] = toDayIso.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

// Bir ISO datetime'ın TARİH kısmını ±N gün kaydırır, SAATİ aynen korur (duvar saati).
// "2026-06-15T09:00:00Z" + 2 → "2026-06-17T09:00:00Z".
export function shiftIsoByDays(iso: string, deltaDays: number): string {
  const datePart = iso.slice(0, 10);
  const rest = iso.slice(10); // "THH:mm:ss" + varsa Z/offset
  return `${addDaysIso(datePart, deltaDays)}${rest}`;
}

// ── Görüntüleme yardımcıları (Panel Yeniden Tasarım) ─────────────────────────────
// Tarihler "duvar takvimi" (yyyy-mm-dd) olarak ele alınır: Date.UTC + timeZone "UTC" ile
// biçimlenir → tarayıcı/sunucu saat dilimi günü KAYDIRMAZ. ISO tarih (yyyy-mm-dd) kabul
// eder; datetime verilirse ilk 10 karakteri kullanır.
const BUSINESS_TZ = "Europe/Istanbul";

function utcDate(dateIso: string): Date {
  const [y, m, d] = dateIso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fmt(dateIso: string, options: Intl.DateTimeFormatOptions): string {
  const d = utcDate(dateIso);
  if (Number.isNaN(d.getTime())) return ""; // boş/bozuk girdi render'ı çökertmesin
  return new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", ...options }).format(d);
}

/** İşletmenin bugünü (yyyy-mm-dd, İstanbul). `new Date().toISOString()` gece yarısından
 *  sonra 3 saat boyunca DÜNÜ verir — "bugün" hesabında bunu kullan. */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** İstanbul saatine göre selamlama. */
export function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TZ, hour: "2-digit", hour12: false }).format(new Date()),
  );
  if (hour >= 5 && hour < 12) return "Günaydın";
  if (hour >= 12 && hour < 18) return "İyi günler";
  if (hour >= 18 && hour < 23) return "İyi akşamlar";
  return "İyi geceler";
}

/** "11 Aralık Cuma" */
export function formatDayLong(dateIso: string): string {
  return fmt(dateIso, { day: "numeric", month: "long", weekday: "long" });
}

/** "11 Aralık 2026" */
export function formatDate(dateIso: string): string {
  return fmt(dateIso, { day: "numeric", month: "long", year: "numeric" });
}

/** "11 Ara" */
export function formatDayShort(dateIso: string): string {
  return fmt(dateIso, { day: "numeric", month: "short" });
}

/** "Cum" */
export function formatWeekdayShort(dateIso: string): string {
  return fmt(dateIso, { weekday: "short" });
}

/** "Aralık 2026" */
export function formatMonthYear(dateIso: string): string {
  return fmt(dateIso, { month: "long", year: "numeric" });
}

/** "11 Ara" · "11–13 Ara" · "28 Kas – 2 Ara" */
export function formatDayRange(startIso: string, endIso: string): string {
  const s = startIso.slice(0, 10);
  const e = endIso.slice(0, 10);
  if (s === e) return formatDayShort(s);
  if (s.slice(0, 7) === e.slice(0, 7)) return `${Number(s.slice(8, 10))}–${formatDayShort(e)}`;
  return `${formatDayShort(s)} – ${formatDayShort(e)}`;
}

/** GERÇEK bir an (createdAt, sentAt… — duvar saati DEĞİL) → İstanbul'a göre "11 Ara 09:42".
 *  Vardiya saatleri duvar saatidir; onlar için `formatTime` kullan. */
export function formatInstant(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("tr-TR", {
    timeZone: BUSINESS_TZ,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("hour")}:${get("minute")}`;
}

/** GERÇEK bir an → İstanbul saati: "09:42". */
export const formatInstantTime = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { timeZone: BUSINESS_TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** GERÇEK bir an → İstanbul'a göre günü: "21 Ocak 2027". */
export function formatInstantDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", { timeZone: BUSINESS_TZ, day: "numeric", month: "long", year: "numeric" }).format(d);
}

/** İşletmenin (İstanbul) bu haftasının pazartesisi — `mondayOf(new Date())` gece 00–03
 *  arası UTC'de önceki güne düşüp önceki haftayı verir. */
export function thisMondayIso(): string {
  return mondayOf(new Date(`${todayIso()}T00:00:00.000Z`));
}

/** Şu anın İstanbul duvar saati "yyyy-mm-ddTHH:mm" — vardiya saatleriyle (duvar saati)
 *  karşılaştırmak için: `shift.startTime.slice(0, 16) > nowWallClock()` = henüz başlamadı. */
export function nowWallClock(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Telefondaki bir an (ms) → işletme saatiyle "09:05". */
export const atWallClock = (ms: number) => new Date(ms).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
