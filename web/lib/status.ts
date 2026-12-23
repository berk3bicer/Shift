// Durum/tür → Türkçe etiket + rozet tonu. Tek kaynak: ekranlar renk/etiketi burada
// bulur, inline eşleme yazmaz (eskiden izin durumu 3 ayrı yerde farklı renkteydi).
import type { BadgeTone } from "@/components/ui/Badge";
import { AvailabilityStatus, TimeOffStatus, TimeOffType } from "@/lib/types";

type StatusMeta = { label: string; tone: BadgeTone };

export const TIME_OFF_STATUS: Record<number, StatusMeta> = {
  [TimeOffStatus.Pending]: { label: "Bekliyor", tone: "warning" },
  [TimeOffStatus.Approved]: { label: "Onaylandı", tone: "success" },
  [TimeOffStatus.Rejected]: { label: "Reddedildi", tone: "danger" },
  [TimeOffStatus.Cancelled]: { label: "İptal edildi", tone: "neutral" },
};

// Personelin bildirdiği müsaitlik
export const AVAILABILITY_STATUS: Record<number, StatusMeta> = {
  [AvailabilityStatus.Pending]: { label: "Yönetici onayı bekliyor", tone: "warning" },
  [AvailabilityStatus.Approved]: { label: "Onaylandı", tone: "success" },
  [AvailabilityStatus.Rejected]: { label: "Onaylanmadı", tone: "danger" },
};

export const TIME_OFF_TYPE: Record<number, string> = {
  [TimeOffType.Annual]: "Yıllık izin",
  [TimeOffType.Unpaid]: "Ücretsiz izin",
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

// Personelin kendi vardiyası (ShiftStatus). Taslak (0) personele gelmez; 1=Yayında normal → rozet yok.
export const SHIFT_STATUS: Record<number, StatusMeta> = {
  2: { label: "Havuzda", tone: "warning" },
  3: { label: "Havuzdan alındı", tone: "success" },
};

// Kontrol listesi türü (0=Açılış, 1=Kapanış, 2=Özel)
export const CHECKLIST_TYPE: Record<number, StatusMeta> = {
  0: { label: "Açılış", tone: "accent" },
  1: { label: "Kapanış", tone: "info" },
  2: { label: "Gün içi", tone: "neutral" },
};

export function metaOr(map: Record<number, StatusMeta>, key: number): StatusMeta {
  return map[key] ?? { label: "Bilinmiyor", tone: "neutral" };
}
