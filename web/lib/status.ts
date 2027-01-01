// Durum/tür → Türkçe etiket + rozet tonu. Tek kaynak: ekranlar renk/etiketi burada
// bulur, inline eşleme yazmaz (eskiden izin durumu 3 ayrı yerde farklı renkteydi).
import type { BadgeTone } from "@/components/ui/Badge";
import { AvailabilityStatus, PayKind, TimeOffStatus, TimeOffType, TimesheetState } from "@/lib/types";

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

// Cetvelde ve ay sonu pusulasında izin harfleri; açıklaması ekranda ve kâğıtta yazar.
export const LEAVE_LETTER: Record<number, string> = {
  [TimeOffType.Annual]: "Yİ",
  [TimeOffType.Unpaid]: "Üİ",
  [TimeOffType.Sick]: "R",
  [TimeOffType.Excuse]: "M",
};

export const PAY_KIND: Record<number, string> = {
  [PayKind.Advance]: "Avans",
  [PayKind.Deduction]: "Kesinti",
  [PayKind.Bonus]: "Ek ödeme",
};

// Personelin aylık saat onayı. Beklenen durumlar sakin (quiet) yazılır.
export const TIMESHEET_STATE: Record<number, StatusMeta> = {
  [TimesheetState.NotSent]: { label: "Gönderilmedi", tone: "neutral" },
  [TimesheetState.Waiting]: { label: "Onayı bekleniyor", tone: "neutral" },
  [TimesheetState.Approved]: { label: "Onayladı", tone: "success" },
  [TimesheetState.Disputed]: { label: "İtiraz etti", tone: "warning" },
  [TimesheetState.Outdated]: { label: "Saatler değişti", tone: "warning" },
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

// Ürünün stok durumu (sunucu: StockState)
export const STOCK_STATE: Record<number, StatusMeta> = {
  0: { label: "Sayılmadı", tone: "neutral" },
  1: { label: "Yeterli", tone: "success" },
  2: { label: "Azaldı", tone: "warning" },
  3: { label: "Bitti", tone: "danger" },
};

// Sipariş durumu (sunucu: StockOrderStatus)
export const STOCK_ORDER_STATUS: Record<number, StatusMeta> = {
  0: { label: "Taslak", tone: "neutral" },
  1: { label: "Yolda", tone: "info" },
  2: { label: "Bir kısmı geldi", tone: "warning" },
  3: { label: "Geldi", tone: "success" },
  4: { label: "İptal", tone: "neutral" },
};
