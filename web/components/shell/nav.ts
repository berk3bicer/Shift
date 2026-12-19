import {
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  ListTodo,
  Megaphone,
  NotebookPen,
  Palmtree,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// Yönetici menüsü — TEK kaynak (masaüstü kenar menü + mobil çekmece aynı listeyi çizer).
// Eski üst menü 13 sayfanın 10'unu açılır grupların içine saklıyordu; artık hepsi görünür,
// gruplar yalnız başlık olarak duruyor.
export type NavItem = { href: string; label: string; icon: LucideIcon };
export type NavGroup = { label?: string; items: NavItem[] };

export const MANAGER_NAV: NavGroup[] = [
  {
    items: [
      { href: "/dashboard", label: "Ana Sayfa", icon: LayoutDashboard },
      { href: "/schedule", label: "Çizelge", icon: CalendarDays },
    ],
  },
  {
    label: "Ekip",
    items: [
      { href: "/ekip", label: "Ekip", icon: Users },
      { href: "/timeclock", label: "Puantaj", icon: Clock },
      { href: "/timeoff", label: "İzinler", icon: Palmtree },
      { href: "/availability", label: "Müsaitlik", icon: CalendarClock },
    ],
  },
  {
    label: "Operasyon",
    items: [
      { href: "/tasks", label: "Görevler", icon: ListTodo },
      { href: "/checklists", label: "Kontrol Listeleri", icon: ClipboardCheck },
      { href: "/shift-notes", label: "Vardiya Defteri", icon: NotebookPen },
      { href: "/announcements", label: "Duyurular", icon: Megaphone },
    ],
  },
  {
    label: "Finans",
    items: [
      { href: "/payroll", label: "Bordro", icon: Wallet },
      { href: "/reports", label: "Raporlar", icon: ChartColumn },
    ],
  },
];

export const SETTINGS_NAV: NavItem = { href: "/settings", label: "Ayarlar", icon: Settings };

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// me.roles (string) → insan dili. Bilinmeyen rol olduğu gibi gösterilmez, "Yönetici"ye düşer.
export function roleLabel(roles: string[]): string {
  if (roles.includes("Owner")) return "İşletme sahibi";
  if (roles.includes("Manager")) return "Yönetici";
  if (roles.includes("AssistantManager")) return "Kıdemli personel";
  if (roles.includes("Staff")) return "Personel";
  return "Yönetici";
}
