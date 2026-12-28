import { addDaysIso } from "./date";

// Aynı başlık, Türkçe büyük/küçük harf farkı gözetmeden (sunucudaki kural).
const fold = (title: string) => title.trim().toLocaleUpperCase("tr-TR");

export const findFavorite = <T extends { title: string }>(favorites: T[], title: string) =>
  favorites.find((f) => fold(f.title) === fold(title));

export type DueChoice = "today" | "tomorrow" | "none";

export const dueFor = (choice: DueChoice, today: string): string | null =>
  choice === "none" ? null : choice === "today" ? today : addDaysIso(today, 1);
