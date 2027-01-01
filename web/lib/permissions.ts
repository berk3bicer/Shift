import { RoleType } from "./types";

// Bir rolün açabildiği işler. Sayılar sunucudaki Permission ile aynıdır
// (src/Shift.Domain/Entities/CustomRole.cs); tests/rules.test.ts ikisini karşılaştırır.
export const Permission = {
  Schedule: 1 << 0,
  ShiftRequests: 1 << 1,
  TimeOff: 1 << 2,
  TimeClock: 1 << 3,
  ClockFix: 1 << 4,
  Team: 1 << 5,
  Pay: 1 << 6,
  Reports: 1 << 7,
  Tips: 1 << 8,
  Tasks: 1 << 9,
  Training: 1 << 10,
  TrainingCards: 1 << 11,
  Checklists: 1 << 12,
  Hygiene: 1 << 13,
  ManagerNotes: 1 << 14,
  Announcements: 1 << 15,
  Pulse: 1 << 16,
  ClockSettings: 1 << 17,
  DayClose: 1 << 18,
  Documents: 1 << 19,
  Stock: 1 << 20,
} as const;

export const ALL_PERMISSIONS = Object.values(Permission).reduce((all, p) => all | p, 0);

// Pilotta sahipte de kapalı işler (sunucu: AccessScope).
export const PILOT_CLOSED = Permission.Pay | Permission.Tips | Permission.Documents;
/** Pilotta gösterilecek ve kopyalanacak izinler; kayıtlı rolün taşıdığı bit ayrıca korunur. */
export const openPermissions = (permissions: number, pilot: boolean): number => (pilot ? permissions & ~PILOT_CLOSED : permissions);

export type PermissionItem = { value: number; label: string; hint: string; base?: number };

// Rol penceresindeki sıra menüdeki sıradır. base: o olmadan bu iş yapılamaz, birlikte açılır.
export const PERMISSION_GROUPS: { label: string; items: PermissionItem[] }[] = [
  {
    label: "Çizelge ve ekip",
    items: [
      { value: Permission.Schedule, label: "Çizelge", hint: "Vardiya yazar, yayınlar, yerine kişi arar" },
      { value: Permission.ShiftRequests, label: "Takas ve havuz talepleri", hint: "Onaylar ya da reddeder" },
      { value: Permission.TimeOff, label: "İzin ve müsaitlik", hint: "Talepleri görür ve karar verir" },
      { value: Permission.TimeClock, label: "Puantajı görme", hint: "Giriş çıkışları görür, QR kodunu açar" },
      { value: Permission.ClockFix, label: "Puantajı onaylama", hint: "Saati düzeltir, fazla mesaiyi onaylar", base: Permission.TimeClock },
      { value: Permission.ClockSettings, label: "Giriş-çıkış ayarı", hint: "QR mı düğme mi, molalar kaydedilsin mi seçer", base: Permission.TimeClock },
      { value: Permission.Team, label: "Ekip", hint: "Kişi ekler ve davet eder, hesabını kapatır" },
      { value: Permission.Documents, label: "Belgeler", hint: "Ekibin belgelerini ve dosyalarını görür, ekler" },
      { value: Permission.Training, label: "Eğitim ve beceri", hint: "Kimin neyi bildiğini görür, onaylar" },
      { value: Permission.TrainingCards, label: "Eğitim kartı yazma", hint: "Kart ekler, düzenler, siler", base: Permission.Training },
      { value: Permission.Pulse, label: "Nabız ve takdir", hint: "Vardiya cevaplarını görür, teşekkür eder" },
    ],
  },
  {
    label: "Operasyon",
    items: [
      { value: Permission.DayClose, label: "Günü kapatma", hint: "Günün açık işlerini görür, günü kapatır" },
      { value: Permission.Tasks, label: "Görevler", hint: "Görev verir ve düzenler" },
      { value: Permission.Checklists, label: "Kontrol listesi hazırlama", hint: "Listeleri yazar ve değiştirir" },
      { value: Permission.Hygiene, label: "Hijyen defteri", hint: "Aylık kaydı görür ve yazdırır" },
      { value: Permission.Stock, label: "Stok ve sipariş", hint: "Ürünleri sayar, sipariş hazırlar, geleni işler" },
      { value: Permission.ManagerNotes, label: "Yönetici notları", hint: "Yöneticilere yazılanları görür, her notu silebilir" },
      { value: Permission.Announcements, label: "Duyurular", hint: "Şubesine duyuru yazar" },
    ],
  },
  {
    label: "Finans",
    items: [
      { value: Permission.Pay, label: "Ücret ve bordro", hint: "Personelin ücretini ve maliyeti görür, değiştiremez" },
      { value: Permission.Tips, label: "Bahşiş", hint: "Bahşişi dağıtır" },
      { value: Permission.Reports, label: "Raporlar", hint: "Çalışılan saatlerin dökümü" },
    ],
  },
];

const ITEMS = PERMISSION_GROUPS.flatMap((g) => g.items);

// Kutuyu açınca dayandığı iş de açılır; dayandığı iş kapanınca ona bağlı olan da kapanır.
export function togglePermission(current: number, item: PermissionItem, on: boolean): number {
  if (on) return current | item.value | (item.base ?? 0);
  return ITEMS.filter((i) => i.value === item.value || i.base === item.value).reduce((p, i) => p & ~i.value, current);
}

export const permissionLabels = (permissions: number): string[] => ITEMS.filter((i) => (permissions & i.value) !== 0).map((i) => i.label);

// Hazır rollerin izinleri: yeni rol bunlardan birinin kopyasıyla başlayabilir.
export const ROLE_PERMISSIONS: Partial<Record<number, number>> = {
  [RoleType.Manager]: ALL_PERMISSIONS & ~(Permission.ClockSettings | Permission.Documents), // sahip kendi rolünde açar
  [RoleType.AssistantManager]: Permission.Schedule | Permission.TimeClock | Permission.Tasks | Permission.Training | Permission.Hygiene | Permission.DayClose | Permission.Stock,
  [RoleType.Trainer]: Permission.Tasks | Permission.Training | Permission.TrainingCards | Permission.Hygiene,
};
