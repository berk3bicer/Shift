import { canOpenPanel, isManager, isOwner } from "./roles";

// Bildirime tıklayınca açılacak sayfa. Aynı bildirim türü yöneticiyi panele, personeli kendi
// ekranına götürür; zil (NotificationBell) ve telefon bildirimi (/bildirim/[type]) bunu kullanır.
//   self: kişinin KENDİSİYLE ilgili (vardiyam, iznim) → /today ekranı; sahibin /today'i yok → panel
//   manager: yöneticiye gelen iş (onay, geç giriş) → panel; yönetici olmayana gelirse kendi ekranı
//   panel: panele giren herkes (kıdemli dahil) panelde açar
type Audience = "self" | "manager" | "panel";
type Target = { audience: Audience; panel: string; staff: string };

const TARGETS: Record<number, Target> = {
  0: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  1: { audience: "manager", panel: "/timeclock", staff: "/today/clock" },
  2: { audience: "self", panel: "/tasks", staff: "/today/tasks" },
  3: { audience: "panel", panel: "/tasks", staff: "/today/tasks" },
  4: { audience: "manager", panel: "/announcements", staff: "/today/announcements" },
  5: { audience: "self", panel: "/schedule", staff: "/today/pool" },
  6: { audience: "manager", panel: "/dashboard", staff: "/today/pool" },
  7: { audience: "manager", panel: "/schedule", staff: "/today/pool" },
  8: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  9: { audience: "self", panel: "/schedule", staff: "/today/pool" },
  10: { audience: "manager", panel: "/timeoff", staff: "/today/timeoff" },
  11: { audience: "self", panel: "/timeoff", staff: "/today/timeoff" },
  12: { audience: "self", panel: "/timeoff", staff: "/today/timeoff" },
  13: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  14: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  15: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  16: { audience: "self", panel: "/timeclock", staff: "/today/clock" },
  17: { audience: "self", panel: "/payroll", staff: "/today/clock" },
  18: { audience: "self", panel: "/payroll", staff: "/today/clock" },
  19: { audience: "self", panel: "/ekip", staff: "/today" },
  20: { audience: "manager", panel: "/ekip", staff: "/today" },
  21: { audience: "self", panel: "/schedule", staff: "/today" },
  22: { audience: "manager", panel: "/timeclock", staff: "/today/clock" },
  23: { audience: "manager", panel: "/timeclock", staff: "/today/clock" },
  24: { audience: "panel", panel: "/shift-notes", staff: "/today/notes" },
  25: { audience: "manager", panel: "/availability", staff: "/today/availability" },
  26: { audience: "panel", panel: "/checklists", staff: "/today/checklists" },
  27: { audience: "self", panel: "/dashboard", staff: "/today/trades" },
  28: { audience: "manager", panel: "/dashboard", staff: "/today/trades" },
  29: { audience: "self", panel: "/schedule", staff: "/today/shifts" },
  30: { audience: "self", panel: "/dashboard", staff: "/today/trades" },
  31: { audience: "self", panel: "/availability", staff: "/today/availability" },
  32: { audience: "self", panel: "/availability", staff: "/today/availability" },
  33: { audience: "panel", panel: "/schedule", staff: "/today/shifts" },
  34: { audience: "self", panel: "/schedule", staff: "/today/cover" },
  35: { audience: "panel", panel: "/schedule", staff: "/today/shifts" },
  36: { audience: "self", panel: "/checklists", staff: "/today/checklists" },
  37: { audience: "panel", panel: "/checklists", staff: "/today/checklists" },
  38: { audience: "panel", panel: "/checklists", staff: "/today/checklists" },
  39: { audience: "self", panel: "/pulse", staff: "/today/thanks" },
  40: { audience: "manager", panel: "/pulse", staff: "/today/thanks" },
  41: { audience: "panel", panel: "/training", staff: "/today/training" },
  42: { audience: "self", panel: "/training", staff: "/today/training" },
  43: { audience: "self", panel: "/documents", staff: "/today/documents" },
  44: { audience: "self", panel: "/tips", staff: "/today/tips" },
  45: { audience: "self", panel: "/timeoff", staff: "/today/timeoff" },
};

export function notificationTarget(type: number, roles: string[]): string {
  const t = TARGETS[type];
  if (!t) return canOpenPanel(roles) ? "/dashboard" : "/today";
  const toPanel =
    t.audience === "self" ? isOwner(roles) : t.audience === "manager" ? isManager(roles) : canOpenPanel(roles);
  return toPanel ? t.panel : t.staff;
}
