import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  Clock,
  CreditCard,
  LayoutDashboard,
  ListTodo,
  Megaphone,
  MessageSquare,
  NotebookPen,
  Palmtree,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
  FileCheck,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Thermometer,
} from "lucide-react";
import { isManager, isOwner } from "@/lib/roles";

// Yönetici menüsü — TEK kaynak (masaüstü kenar menü + mobil çekmece aynı listeyi çizer).
// Eski üst menü 13 sayfanın 10'unu açılır grupların içine saklıyordu; artık hepsi görünür,
// gruplar yalnız başlık olarak duruyor.
// managerOnly: kıdemli bu sayfaları görmez (onay, ücret, ekip yönetimi). ownerOnly: yalnız sahip.
export type NavItem = { href: string; label: string; icon: LucideIcon; managerOnly?: true; ownerOnly?: true };
export type NavGroup = { label?: string; items: NavItem[] };

const MANAGER_NAV: NavGroup[] = [
  {
    items: [
      { href: "/dashboard", label: "Ana Sayfa", icon: LayoutDashboard },
      { href: "/schedule", label: "Çizelge", icon: CalendarDays },
    ],
  },
  {
    label: "Ekip",
    items: [
      { href: "/ekip", label: "Ekip", icon: Users, managerOnly: true },
      { href: "/timeclock", label: "Puantaj", icon: Clock },
      { href: "/timeoff", label: "İzinler", icon: Palmtree, managerOnly: true },
      { href: "/availability", label: "Müsaitlik", icon: CalendarClock, managerOnly: true },
      { href: "/documents", label: "Belgeler", icon: FileCheck, ownerOnly: true },
      { href: "/training", label: "Eğitim ve Beceri", icon: GraduationCap },
      { href: "/pulse", label: "Nabız ve Takdir", icon: HeartHandshake, managerOnly: true },
    ],
  },
  {
    label: "Operasyon",
    items: [
      { href: "/tasks", label: "Görevler", icon: ListTodo },
      { href: "/checklists", label: "Kontrol Listeleri", icon: ClipboardCheck },
      { href: "/hygiene", label: "Hijyen Defteri", icon: Thermometer },
      { href: "/shift-notes", label: "Vardiya Defteri", icon: NotebookPen },
      { href: "/announcements", label: "Duyurular", icon: Megaphone, managerOnly: true },
    ],
  },
  {
    label: "Finans",
    items: [
      { href: "/payroll", label: "Bordro", icon: Wallet, managerOnly: true },
      { href: "/tips", label: "Bahşiş", icon: HandCoins, managerOnly: true },
      { href: "/reports", label: "Raporlar", icon: ChartColumn, managerOnly: true },
      { href: "/abonelik", label: "Abonelik", icon: CreditCard, ownerOnly: true },
    ],
  },
];

// Vardiyada çalışan yönetici/kıdemli kendi ekranına (vardiya, takas, izin) buradan geçer.
const MY_SHIFTS_NAV: NavItem = { href: "/today", label: "Kendi vardiyalarım", icon: CalendarCheck };

export function navFor(roles: string[]): NavGroup[] {
  const manager = isManager(roles);
  return MANAGER_NAV.map((g, i) => {
    const items = g.items.filter((item) => (manager || !item.managerOnly) && (isOwner(roles) || !item.ownerOnly));
    return { ...g, items: i === 0 && !isOwner(roles) ? [...items, MY_SHIFTS_NAV] : items };
  }).filter((g) => g.items.length > 0);
}

// Menünün en altındaki sabit satırlar.
const FOOTER_NAV: NavItem[] = [
  { href: "/bize-yaz", label: "Bize yaz", icon: MessageSquare, ownerOnly: true },
  { href: "/settings", label: "Ayarlar", icon: Settings },
];

export const footerNavFor = (roles: string[]): NavItem[] => FOOTER_NAV.filter((i) => isOwner(roles) || !i.ownerOnly);

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// me.roles (string) → insan dili. Bilinmeyen rol olduğu gibi gösterilmez, "Yönetici"ye düşer.
export function roleLabel(roles: string[]): string {
  if (roles.includes("Owner")) return "İşletme sahibi";
  if (roles.includes("Manager")) return "Yönetici";
  if (roles.includes("AssistantManager")) return "Kıdemli";
  if (roles.includes("Staff")) return "Personel";
  return "Yönetici";
}
