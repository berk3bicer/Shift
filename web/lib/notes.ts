import type { BadgeTone } from "@/components/ui/Badge";
import { addDaysIso, formatDayLong, formatDayShort } from "@/lib/date";
import { NoteCategory, type ShiftNoteDto } from "@/lib/types";

// Vardiya defteri başlıkları. subject: cihaz/ürün adı sorulan ve hallolana kadar açık kalanlar
// (sunucudaki NoteRules.Tracked ile aynı).
type NoteMeta = { label: string; tone: BadgeTone; subject?: { label: string; placeholder: string; plural: string }; done?: string; placeholder: string };

export const NOTE_CATEGORY: Record<NoteCategory, NoteMeta> = {
  [NoteCategory.Handover]: { label: "Devir", tone: "neutral", placeholder: "Örn: Kasa sayıldı, vitrin dolu. Cuma 14.00 için 8 kişilik masa ayrıldı" },
  [NoteCategory.Equipment]: {
    label: "Arıza", tone: "danger", done: "Giderildi",
    subject: { label: "Cihaz", placeholder: "Örn: Öğütücü", plural: "Cihazlar" },
    placeholder: "Örn: İnce ayarda takılıyor, servis arandı",
  },
  [NoteCategory.Supply]: {
    label: "Biten ürün", tone: "warning", done: "Geldi",
    subject: { label: "Ürün", placeholder: "Örn: Yulaf sütü", plural: "Ürünler" },
    placeholder: "Örn: Son iki kutu açıldı",
  },
  [NoteCategory.Customer]: { label: "Müşteri", tone: "info", placeholder: "Örn: 6 numaralı masa soğuk servis için geri döndü, yenisi verildi" },
  [NoteCategory.Incident]: { label: "Olay", tone: "accent", placeholder: "Ne oldu, saat kaçta, ne yapıldı?" },
};
export const NOTE_CATEGORIES = Object.keys(NOTE_CATEGORY).map(Number) as NoteCategory[];

export const isTracked = (c: NoteCategory) => !!NOTE_CATEGORY[c].subject;

/** Arıza ya da biten ürün hâlâ bekliyor mu? Görevi bitmişse not da kapanmış sayılır. */
export const isOpenNote = (n: Pick<ShiftNoteDto, "category" | "resolvedAt" | "task">) =>
  isTracked(n.category) && !n.resolvedAt && n.task?.status !== 2;

/** Nottan açılacak görevin hazır hali. category: görev kategorisi (lib/taskMeta sırası). */
export function taskDraft(note: Pick<ShiftNoteDto, "category" | "subject" | "content">) {
  const firstLine = note.content.split("\n")[0].trim();
  const title =
    note.subject && note.category === NoteCategory.Supply ? `${note.subject} siparişi`
    : note.subject ? `${note.subject} arızası`
    : firstLine.length > 80 ? `${firstLine.slice(0, 79)}…`
    : firstLine;
  const category = note.category === NoteCategory.Equipment ? 4 : note.category === NoteCategory.Supply ? 3 : 1;
  // Başlık notun tamamıysa açıklamada tekrarlanmaz.
  return { title, category, description: title === note.content.trim() ? null : note.content || null };
}

export function dayLabel(iso: string, today: string): string {
  if (iso === today) return "Bugün";
  if (iso === addDaysIso(today, -1)) return "Dün";
  return formatDayLong(iso);
}

export function dueLabel(iso: string, today: string): string {
  const day = iso.slice(0, 10);
  return day === today ? "bugün" : day === addDaysIso(today, 1) ? "yarın" : formatDayShort(day);
}

/** Notları gününe göre gruplar; sunucunun sırası (yeni → eski) korunur. */
export function byDay<T extends { noteDate: string }>(notes: T[]): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const n of notes) days.set(n.noteDate, [...(days.get(n.noteDate) ?? []), n]);
  return [...days];
}
