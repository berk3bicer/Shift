import type { PositionDto, SectorApplyInput, SectorApplyResult, SectorPackDto } from "@/lib/types";

// Sektöre göre hazır kurulumun saf kuralları (ekran: components/setup/SectorPack).
// Seçim adlarla tutulur, sunucuya da adlar gider. İşletmede zaten olan (exists) satır seçime girmez.

export const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");

export type SectorSection = "positions" | "lists" | "tasks" | "cards";
export type SectorSelection = Record<SectorSection, string[]>;

/** Bölümde seçilebilecek her şey. custom: kişinin kendi yazdığı pozisyonlar. */
export function selectable(pack: SectorPackDto, section: SectorSection, custom: string[] = []): string[] {
  if (section === "positions") return [...pack.positions.filter((p) => !p.exists).map((p) => p.name), ...custom];
  if (section === "lists") return pack.lists.filter((l) => !l.exists).map((l) => l.name);
  return pack[section].filter((x) => !x.exists).map((x) => x.title);
}

/** Baştan hepsi seçili. */
export const initialSelection = (pack: SectorPackDto, custom: string[] = []): SectorSelection => ({
  positions: selectable(pack, "positions", custom),
  lists: selectable(pack, "lists"),
  tasks: selectable(pack, "tasks"),
  cards: selectable(pack, "cards"),
});

export const selectionCount = (s: SectorSelection) => s.positions.length + s.lists.length + s.tasks.length + s.cards.length;

/** Gönderilecek gövde: paketteki sırayla, yalnız seçili ve henüz olmayanlar. */
export function applyBody(pack: SectorPackDto, selection: SectorSelection, custom: string[]): SectorApplyInput {
  const picked = (section: SectorSection) => selectable(pack, section, custom).filter((n) => selection[section].includes(n));
  return { type: pack.type, positions: picked("positions"), lists: picked("lists"), tasks: picked("tasks"), cards: picked("cards") };
}

/** Listenin, görevin ya da kartın kime düşeceği. Pozisyonu çıkarılmışsa herkese düşer (sunucu da öyle yapar). */
export function positionLabel(pack: SectorPackDto, selection: SectorSelection, name: string | null): string {
  if (!name) return "Herkes";
  const there = pack.positions.some((p) => p.exists && sameName(p.name, name));
  return there || selection.positions.some((p) => sameName(p, name)) ? name : "Herkes";
}

/** Gönderilenler artık işletmede var: yeniden seçilmesin. */
export function markAdded(pack: SectorPackDto, body: SectorApplyInput): SectorPackDto {
  const known = new Set(pack.positions.map((p) => p.name));
  return {
    ...pack,
    positions: [
      ...pack.positions.map((p) => (body.positions.includes(p.name) ? { ...p, exists: true } : p)),
      ...body.positions.filter((n) => !known.has(n)).map((name) => ({ name, colorCode: null, exists: true })),
    ],
    lists: pack.lists.map((l) => (body.lists.includes(l.name) ? { ...l, exists: true } : l)),
    tasks: pack.tasks.map((t) => (body.tasks.includes(t.title) ? { ...t, exists: true } : t)),
    cards: pack.cards.map((c) => (body.cards.includes(c.title) ? { ...c, exists: true } : c)),
  };
}

/** "5 pozisyon, 8 kontrol listesi"; hiçbir şey eklenmediyse null. */
export function addedText(r: SectorApplyResult): string | null {
  const parts = [
    [r.positions, "pozisyon"], [r.lists, "kontrol listesi"], [r.tasks, "favori görev"], [r.cards, "eğitim kartı"],
  ].filter(([n]) => n).map(([n, word]) => `${n} ${word}`);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** Paketteki pozisyon adı işletmede varsa kimliği, yoksa "" (bütün pozisyonlar). */
export const positionIdFor = (positions: Pick<PositionDto, "id" | "name">[], name: string | null) =>
  (name ? positions.find((p) => sameName(p.name, name))?.id : undefined) ?? "";
