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
  MonitorSmartphone,
  NotebookPen,
  Palmtree,
  Settings,
  Store,
  Users,
  Wallet,
  type LucideIcon,
  FileCheck,
  KeyRound,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Thermometer,
} from "lucide-react";
import { Permission } from "@/lib/permissions";
import { can, isOwner, type Access } from "@/lib/roles";
import type { MeResponse } from "@/lib/types";

// Yönetici menüsü — TEK kaynak (soldaki menü ile telefondaki alt çubuk aynı listeyi çizer).
// Eski üst menü 13 sayfanın 10'unu açılır grupların içine saklıyordu; artık hepsi görünür,
// gruplar yalnız başlık olarak duruyor.
// needs: sayfa, bu işlerden biri rolünde açık olana görünür (boşsa panele giren herkese). ownerOnly: yalnız sahip.
export type NavItem = { href: string; label: string; icon: LucideIcon; needs?: number; ownerOnly?: true };
export type NavGroup = { label?: string; items: NavItem[] };

const MANAGER_NAV: NavGroup[] = [
  {
    items: [
      { href: "/dashboard", label: "Ana Sayfa", icon: LayoutDashboard },
      { href: "/schedule", label: "Çizelge", icon: CalendarDays, needs: Permission.Schedule },
    ],
  },
  {
    label: "Ekip",
    items: [
      { href: "/ekip", label: "Ekip", icon: Users, needs: Permission.Team },
      { href: "/subeler", label: "Şubeler", icon: Store, ownerOnly: true },
      { href: "/roller", label: "Roller", icon: KeyRound, ownerOnly: true },
      { href: "/timeclock", label: "Puantaj", icon: Clock, needs: Permission.TimeClock },
      { href: "/sube-ekrani", label: "Şube Ekranı", icon: MonitorSmartphone, needs: Permission.ClockFix },
      { href: "/timeoff", label: "İzinler", icon: Palmtree, needs: Permission.TimeOff },
      { href: "/availability", label: "Müsaitlik", icon: CalendarClock, needs: Permission.TimeOff },
      { href: "/documents", label: "Belgeler", icon: FileCheck, ownerOnly: true },
      { href: "/training", label: "Eğitim ve Beceri", icon: GraduationCap, needs: Permission.Training },
      { href: "/pulse", label: "Nabız ve Takdir", icon: HeartHandshake, needs: Permission.Pulse },
    ],
  },
  {
    label: "Operasyon",
    items: [
      { href: "/tasks", label: "Görevler", icon: ListTodo, needs: Permission.Tasks },
      { href: "/checklists", label: "Kontrol Listeleri", icon: ClipboardCheck },
      { href: "/hygiene", label: "Hijyen Defteri", icon: Thermometer, needs: Permission.Hygiene },
      { href: "/shift-notes", label: "Vardiya Defteri", icon: NotebookPen },
      { href: "/announcements", label: "Duyurular", icon: Megaphone, needs: Permission.Announcements },
    ],
  },
  {
    label: "Finans",
    items: [
      { href: "/payroll", label: "Bordro", icon: Wallet, needs: Permission.Pay },
      { href: "/tips", label: "Bahşiş", icon: HandCoins, needs: Permission.Tips },
      { href: "/reports", label: "Raporlar", icon: ChartColumn, needs: Permission.Reports },
      { href: "/abonelik", label: "Abonelik", icon: CreditCard, ownerOnly: true },
    ],
  },
];

// Vardiyada çalışan yönetici/kıdemli kendi ekranına (vardiya, takas, izin) buradan geçer.
const MY_SHIFTS_NAV: NavItem = { href: "/today", label: "Kendi vardiyalarım", icon: CalendarCheck };

const visible = (me: Access) => (item: NavItem) => (isOwner(me.roles) || !item.ownerOnly) && (item.needs === undefined || can(me, item.needs));

export function navFor(me: Access): NavGroup[] {
  return MANAGER_NAV.map((g, i) => {
    const items = g.items.filter(visible(me));
    return { ...g, items: i === 0 && !isOwner(me.roles) ? [...items, MY_SHIFTS_NAV] : items };
  }).filter((g) => g.items.length > 0);
}

// Bağlantının sayfası bu kişiye açık mı? Açamayacağı sayfaya giden satır ve düğme gösterilmez.
export const canOpen = (me: Access, href: string) => navFor(me).some((g) => g.items.some((i) => i.href === href.split("?")[0]));

// Menünün en altındaki sabit satırlar.
const FOOTER_NAV: NavItem[] = [
  { href: "/bize-yaz", label: "Bize yaz", icon: MessageSquare, ownerOnly: true },
  { href: "/settings", label: "Ayarlar", icon: Settings, needs: Permission.Schedule | Permission.TimeClock | Permission.Pay | Permission.Reports },
];

export const footerNavFor = (me: Access): NavItem[] => FOOTER_NAV.filter(visible(me));

// Telefonda altta duran yerler: açabildiklerinin ilk dördü. Kalanı Menü'de gruplarıyla durur.
const PHONE_TABS = ["/dashboard", "/schedule", "/timeclock", "/tasks", "/checklists", "/shift-notes", "/training"];

export function phoneNavFor(me: Access): { tabs: NavItem[]; rest: NavGroup[] } {
  const groups = navFor(me);
  const all = groups.flatMap((g) => g.items);
  const tabs = PHONE_TABS.flatMap((href) => all.find((i) => i.href === href) ?? []).slice(0, 4);
  const rest = [...groups, { label: "Hesap", items: footerNavFor(me) }]
    .map((g) => ({ ...g, items: g.items.filter((i) => !tabs.includes(i)) }))
    .filter((g) => g.items.length > 0);
  return { tabs, rest };
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// me.roles (string) → insan dili. İşletmenin kendi rolü sahibin verdiği adla görünür.
export function roleLabel({ roles, roleName }: Pick<MeResponse, "roles" | "roleName">): string {
  if (roleName) return roleName;
  if (roles.includes("Owner")) return "İşletme sahibi";
  if (roles.includes("Manager")) return "Yönetici";
  if (roles.includes("AssistantManager")) return "Kıdemli";
  if (roles.includes("Trainer")) return "Eğitmen";
  if (roles.includes("Staff")) return "Personel";
  return "Yönetici";
}
