import { ALL_PERMISSIONS, Permission } from "./permissions";
import { can, homePathFor, isOwner, type Access } from "./roles";

// Bildirime tıklayınca açılacak sayfa. Aynı bildirim türü yöneticiyi panele, personeli kendi
// ekranına götürür; zil (NotificationBell) ve telefon bildirimi (/bildirim/[type]) bunu kullanır.
//   self: kişinin KENDİSİYLE ilgili (vardiyam, iznim) → /today ekranı; sahibin /today'i yok → panel
//   sayı: panel sayfası bu iş rolünde açık olana açılır, diğerleri kendi ekranına gider
type Target = { audience: "self" | number; panel: string; staff: string };

const TARGETS: Record<number, Target> = {
  0: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  1: { audience: Permission.TimeClock, panel: "/timeclock", staff: "/today/clock" },
  2: { audience: "self", panel: "/tasks", staff: "/today/tasks" },
  3: { audience: Permission.Tasks, panel: "/tasks", staff: "/today/tasks" },
  4: { audience: Permission.Announcements, panel: "/announcements", staff: "/today/announcements" },
  5: { audience: "self", panel: "/schedule", staff: "/today/pool?bolum=al" },
  6: { audience: Permission.ShiftRequests, panel: "/dashboard", staff: "/today/pool" },
  7: { audience: Permission.Schedule, panel: "/schedule", staff: "/today/pool" },
  8: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  9: { audience: "self", panel: "/schedule", staff: "/today/pool" },
  10: { audience: Permission.TimeOff, panel: "/timeoff", staff: "/today/timeoff" },
  11: { audience: "self", panel: "/timeoff", staff: "/today/timeoff" },
  12: { audience: "self", panel: "/timeoff", staff: "/today/timeoff" },
  13: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  14: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  15: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  16: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  17: { audience: "self", panel: "/payroll", staff: "/today/hours" },
  18: { audience: "self", panel: "/payroll", staff: "/today/hours" },
  19: { audience: "self", panel: "/ekip", staff: "/today" },
  20: { audience: Permission.Team, panel: "/ekip", staff: "/today" },
  21: { audience: "self", panel: "/schedule", staff: "/today" },
  22: { audience: Permission.ClockFix, panel: "/timeclock", staff: "/today/clock" },
  23: { audience: Permission.TimeClock, panel: "/timeclock", staff: "/today/clock" },
  24: { audience: ALL_PERMISSIONS, panel: "/shift-notes", staff: "/today/notes" },
  25: { audience: Permission.TimeOff, panel: "/availability", staff: "/today/availability" },
  26: { audience: ALL_PERMISSIONS, panel: "/checklists", staff: "/today/checklists" },
  27: { audience: "self", panel: "/dashboard", staff: "/today/trades" },
  28: { audience: Permission.ShiftRequests, panel: "/dashboard", staff: "/today/trades" },
  29: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  30: { audience: "self", panel: "/dashboard", staff: "/today/trades" },
  31: { audience: "self", panel: "/availability", staff: "/today/availability" },
  32: { audience: "self", panel: "/availability", staff: "/today/availability" },
  33: { audience: Permission.Schedule, panel: "/schedule", staff: "/today/shifts" },
  34: { audience: "self", panel: "/schedule", staff: "/today/cover" },
  35: { audience: Permission.Schedule, panel: "/schedule", staff: "/today/shifts" },
  36: { audience: "self", panel: "/checklists", staff: "/today/checklists" },
  37: { audience: ALL_PERMISSIONS, panel: "/checklists", staff: "/today/checklists" },
  38: { audience: ALL_PERMISSIONS, panel: "/checklists", staff: "/today/checklists" },
  39: { audience: "self", panel: "/pulse", staff: "/today/thanks" },
  40: { audience: Permission.Pulse, panel: "/pulse", staff: "/today/thanks" },
  41: { audience: Permission.Training, panel: "/training", staff: "/today/training" },
  42: { audience: "self", panel: "/training", staff: "/today/training" },
  43: { audience: "self", panel: "/documents", staff: "/today/documents" },
  44: { audience: "self", panel: "/tips", staff: "/today/tips" },
  45: { audience: "self", panel: "/timeoff", staff: "/today/timeoff" },
  46: { audience: Permission.ClockFix, panel: "/timeclock", staff: "/today/clock" },
  47: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  48: { audience: Permission.ClockFix, panel: "/timeclock", staff: "/today/clock" },
  49: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  50: { audience: Permission.Pay, panel: "/avans", staff: "/today/hours" },
  51: { audience: "self", panel: "/payroll", staff: "/today/hours" },
  52: { audience: "self", panel: "/payroll", staff: "/today/hours" },
  53: { audience: "self", panel: "/payroll", staff: "/today/hours" },
  54: { audience: Permission.ClockFix, panel: "/cetvel", staff: "/today/hours" },
  55: { audience: Permission.ClockFix, panel: "/timeclock", staff: "/today/clock" },
  56: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  57: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  58: { audience: Permission.Documents, panel: "/documents", staff: "/today/documents" },
  59: { audience: "self", panel: "/documents", staff: "/today/documents" },
  60: { audience: "self", panel: "/documents", staff: "/today/documents" },
  61: { audience: Permission.Schedule, panel: "/schedule", staff: "/today/pool" },
  62: { audience: Permission.TimeClock, panel: "/dashboard", staff: "/today" },
  63: { audience: Permission.Stock, panel: "/stok", staff: "/today" },
};

export function notificationTarget(type: number, me: Access): string {
  const t = TARGETS[type];
  if (!t) return homePathFor(me);
  return (t.audience === "self" ? isOwner(me.roles) : can(me, t.audience)) ? t.panel : t.staff;
}

// Açılacak sayfa için seçilecek şube; yoksa seçim olduğu gibi kalır. Sunucu şubeyi yalnız birden çok şubesi
// olana ve açabildiği şube için yollar. Personel ekranları seçili şubeye bakmaz, orada seçim değişmez.
export function notificationBranch(target: string, branchId: string | null | undefined): string | null {
  return branchId && !target.startsWith("/today") ? branchId : null;
}
