import type { DayCloseItem, DayCloseKey } from "./types";
import { addDaysIso } from "./date";

export const DAY_START_HOUR = 6; // gece 06:00'ya kadar iş günü dündür
export const DAYS_BACK = 7;

/** Duvar saatinden ("yyyy-mm-ddTHH:mm") iş günü. */
export function businessDay(now: string): string {
  const day = now.slice(0, 10);
  return Number(now.slice(11, 13)) < DAY_START_HOUR ? addDaysIso(day, -1) : day;
}

/** Adresten gelen günü açılabilir aralığa oturtur: son yedi gün ve bugün. */
export function pickDay(asked: string | undefined, today: string): string {
  return asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today && asked >= addDaysIso(today, -DAYS_BACK) ? asked : today;
}

export const openItems = (items: DayCloseItem[]) => items.filter((i) => !i.ok);

/** Sayfanın başındaki tek cümle. count: sunucunun açık iş sayısı (yarının çizelgesi sayılmaz). */
export function statusText(count: number, items: DayCloseItem[], isToday: boolean): string {
  if (count > 0) return isToday ? `${count} iş açık` : `Gün kapatılmadı, ${count} iş açık`;
  if (openItems(items).length > 0) return "Açık iş yok, çizelgeye bir bak";
  return "Her şey tamam, günü kapatabilirsin";
}

/** Ertesi günün çizelgesi, kısa satırlar. */
export function tomorrowLines(t: DayCloseItem): string[] {
  const { people = 0, draftCount = 0, openShiftCount = 0, firstStart } = t;
  const lines = [
    draftCount ? `${draftCount} taslak yayınlanmadı` : null,
    openShiftCount ? `${openShiftCount} açık vardiya` : null,
    people ? `${people} kişi${firstStart ? `, ilk giriş ${firstStart}` : ""}` : null,
  ].filter((l) => l !== null);
  return lines.length ? lines : ["Vardiya yazılmamış"];
}

type ItemMeta = {
  title: string; // açık iş
  done: string; // tamamsa tek satır
  href: string;
  action: string;
};

/** Maddenin metinleri ve onu halledeceği sayfa. past: bugünden önceki bir güne bakılıyor. */
export function itemMeta(key: DayCloseKey, date: string, past: boolean): ItemMeta {
  const next = past ? "Ertesi günün" : "Yarının";
  const clock = past ? `/timeclock?month=${date.slice(0, 7)}` : "/timeclock";
  return {
    openClocks: { title: "Çıkış yapmayanlar", done: "Herkes çıkış yapmış", href: clock, action: "Puantajı aç" },
    pendingClocks: { title: "Onay bekleyen saatler", done: "Onay bekleyen saat yok", href: clock, action: "Puantajı aç" },
    noShows: { title: "Giriş yapmayanlar", done: "Vardiyası olan herkes giriş yapmış", href: clock, action: "Puantajı aç" },
    checklists: { title: "Bitmeyen listeler", done: "Listeler tamam", href: `/checklists?date=${date}`, action: "Listeleri aç" },
    tasks: { title: "Bitmeyen görevler", done: "Açık görev yok", href: "/tasks", action: "Görevleri aç" },
    notes: { title: "Açık arıza ve biten ürünler", done: "Açık arıza ya da biten ürün yok", href: "/shift-notes", action: "Defteri aç" },
    tomorrow: { title: `${next} çizelgesi`, done: `${next} çizelgesi hazır`, href: `/schedule?week=${mondayIso(addDaysIso(date, 1))}`, action: "Çizelgeyi aç" },
  }[key];
}

function mondayIso(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  return addDaysIso(day, -((d.getUTCDay() + 6) % 7));
}

/** "23:40" → "23:40'ta". Ek, okunan son sayıya göre gelir (dakika sıfırsa saate). */
export function atClock(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  const n = minute || hour;
  const ones = ["da", "de", "de", "te", "te", "te", "da", "de", "de", "da"];
  const tens = ["da", "da", "de", "da", "ta", "de"];
  return `${time}'${n % 10 ? ones[n % 10] : tens[n / 10]}`;
}
