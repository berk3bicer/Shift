// Görev enum'larının Türkçe etiketleri + renkleri (index = enum değeri).
export const STATUS_LABEL = ["Yapılacak", "Devam Ediyor", "Tamamlandı"];
export const STATUS_ORDER = [0, 1, 2]; // ToDo, InProgress, Done

export const PRIORITY_LABEL = ["Düşük", "Orta", "Yüksek", "Acil"];
// Eski sınıf dizisi — yeni kodda lib/status.ts → TASK_PRIORITY + <Badge tone> kullan.
export const PRIORITY_BADGE = [
  "bg-subtle text-muted",
  "bg-info-soft text-info-ink",
  "bg-warning-soft text-warning-ink",
  "bg-danger-soft text-danger-ink",
];

export const CATEGORY_LABEL = ["Temizlik", "Servis", "Hazırlık", "Tedarik", "Teknik", "Eğitim"];
