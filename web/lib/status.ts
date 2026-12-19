// Durum/tür → Türkçe etiket + rozet tonu. Tek kaynak: ekranlar renk/etiketi burada
// bulur, inline eşleme yazmaz (eskiden izin durumu 3 ayrı yerde farklı renkteydi).
import type { BadgeTone } from "@/components/ui/Badge";
import { TimeOffStatus, TimeOffType } from "@/lib/types";

type StatusMeta = { label: string; tone: BadgeTone };

export const TIME_OFF_STATUS: Record<number, StatusMeta> = {
  [TimeOffStatus.Pending]: { label: "Bekliyor", tone: "warning" },
  [TimeOffStatus.Approved]: { label: "Onaylandı", tone: "success" },
  [TimeOffStatus.Rejected]: { label: "Reddedildi", tone: "danger" },
};

export const TIME_OFF_TYPE: Record<number, string> = {
  [TimeOffType.Annual]: "Yıllık izin",
  [TimeOffType.Sick]: "Hastalık izni",
  [TimeOffType.Excuse]: "Mazeret izni",
};

// Görev durumu (0=ToDo, 1=InProgress, 2=Done)
export const TASK_STATUS: Record<number, StatusMeta> = {
  0: { label: "Yapılacak", tone: "neutral" },
  1: { label: "Devam ediyor", tone: "info" },
  2: { label: "Tamamlandı", tone: "success" },
};

// Görev önceliği (0=Düşük … 3=Acil)
export const TASK_PRIORITY: Record<number, StatusMeta> = {
  0: { label: "Düşük", tone: "neutral" },
  1: { label: "Orta", tone: "info" },
  2: { label: "Yüksek", tone: "warning" },
  3: { label: "Acil", tone: "danger" },
};

// Vardiya havuzu durumu (1=Published açık, 2=UpForGrabs havuzda, 3=Filled)
export const POOL_STATUS: Record<number, StatusMeta> = {
  1: { label: "Açık", tone: "accent" },
  2: { label: "Havuzda", tone: "warning" },
  3: { label: "Dolduruldu", tone: "success" },
};

// Personelin kendi vardiyası (ShiftStatus). 1=Yayında normal durumdur → rozet yok.
export const SHIFT_STATUS: Record<number, StatusMeta> = {
  0: { label: "Taslak", tone: "neutral" },
  2: { label: "Havuzda", tone: "warning" },
  3: { label: "Havuzdan alındı", tone: "success" },
};

export function metaOr(map: Record<number, StatusMeta>, key: number): StatusMeta {
  return map[key] ?? { label: "Bilinmiyor", tone: "neutral" };
}
