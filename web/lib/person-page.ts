import { StaffListKind, type StaffListStepDto } from "@/lib/types";

// Kişi sayfasının sekmeleri. Adresteki ?bolum= açılamayan bir sekmeyi söylüyorsa ilk açılabilen gelir.
export type Section = "bilgiler" | "belgeler" | "liste";

export const pickSection = (asked: string | null | undefined, open: Section[]): Section =>
  open.find((s) => s === asked) ?? open[0];

export const listName = (kind: number) => (kind === StaffListKind.Exit ? "Ayrılış" : "İşe alıştırma");

export const progressText = (steps: Pick<StaffListStepDto, "done">[]) =>
  `${steps.length} işin ${steps.filter((s) => s.done).length} tanesi tamam`;
