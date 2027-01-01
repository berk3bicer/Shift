import {
  ArrowLeftRight,
  Banknote,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  ChartColumn,
  ClipboardCheck,
  Clock,
  CreditCard,
  LayoutDashboard,
  ListTodo,
  Megaphone,
  MessageSquare,
  MonitorSmartphone,
  MoonStar,
  NotebookPen,
  Package,
  Palmtree,
  Settings,
  Sheet,
  Store,
  Users,
  Wallet,
  type LucideIcon,
  FileCheck,
  KeyRound,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Hourglass,
  House,
  Repeat,
  Thermometer,
} from "lucide-react";
import { Permission } from "@/lib/permissions";
import { can, canOpenPanel, isOwner, type Access } from "@/lib/roles";
import type { MeResponse } from "@/lib/types";

// Yönetici menüsü — TEK kaynak (soldaki menü ile telefondaki alt çubuk aynı listeyi çizer).
// Eski üst menü 13 sayfanın 10'unu açılır grupların içine saklıyordu; artık hepsi görünür,
// gruplar yalnız başlık olarak duruyor.
// needs: sayfa, bu işlerden biri rolünde açık olana görünür (boşsa panele giren herkese). ownerOnly: yalnız sahip.
export type NavItem = { href: string; label: string; icon: LucideIcon; needs?: number; ownerOnly?: true; exact?: true };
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
      { href: "/documents", label: "Belgeler", icon: FileCheck, needs: Permission.Documents },
      { href: "/training", label: "Eğitim ve Beceri", icon: GraduationCap, needs: Permission.Training },
      { href: "/pulse", label: "Nabız ve Takdir", icon: HeartHandshake, needs: Permission.Pulse },
    ],
  },
  {
    label: "Operasyon",
    items: [
      { href: "/gunu-kapat", label: "Günü Kapat", icon: MoonStar, needs: Permission.DayClose },
      { href: "/tasks", label: "Görevler", icon: ListTodo, needs: Permission.Tasks },
      { href: "/checklists", label: "Kontrol Listeleri", icon: ClipboardCheck },
      { href: "/hygiene", label: "Hijyen Defteri", icon: Thermometer, needs: Permission.Hygiene },
      { href: "/stok", label: "Stok ve Sipariş", icon: Package, needs: Permission.Stock },
      { href: "/shift-notes", label: "Vardiya Defteri", icon: NotebookPen },
      { href: "/announcements", label: "Duyurular", icon: Megaphone, needs: Permission.Announcements },
    ],
  },
  {
    label: "Finans",
    items: [
      { href: "/payroll", label: "Bordro", icon: Wallet, needs: Permission.Pay },
      { href: "/avans", label: "Avans ve Ek Ödeme", icon: Banknote, needs: Permission.Pay },
      { href: "/cetvel", label: "Puantaj Cetveli", icon: Sheet, needs: Permission.Reports | Permission.Pay | Permission.TimeClock },
      { href: "/tips", label: "Bahşiş", icon: HandCoins, needs: Permission.Tips },
      { href: "/reports", label: "Raporlar", icon: ChartColumn, needs: Permission.Reports },
      { href: "/abonelik", label: "Abonelik", icon: CreditCard, ownerOnly: true },
    ],
  },
];

// Vardiyada çalışan yönetici/kıdemli kendi ekranına (vardiya, takas, izin) buradan geçer.
const MY_SHIFTS_NAV: NavItem = { href: "/today", label: "Kendi vardiyalarım", icon: CalendarCheck };

const MONEY_PAGES = ["/payroll", "/avans", "/tips"];

const visible = (me: Access) => (item: NavItem) => (isOwner(me.roles) || !item.ownerOnly) && (item.needs === undefined || can(me, item.needs));

// Personelin yan menüsü (bilgisayar ve tablet). Telefonda aynı yerler alt çubukta ve Bugün'deki karolardadır.
// extras: yalnız kaydı olana görünen sayfalar. exact: alt sayfaları menüde kendi satırıyla duran yer.
export type StaffExtras = { tips: boolean; documents: boolean };

function staffNav(extras: StaffExtras): NavGroup[] {
  return [
    {
      items: [
        { href: "/today", label: "Bugün", icon: House, exact: true },
        { href: "/today/clock", label: "Giriş / Çıkış", icon: Clock },
      ],
    },
    {
      label: "Vardiya",
      items: [
        { href: "/today/shifts", label: "Vardiyalarım", icon: CalendarCheck, exact: true },
        { href: "/today/shifts/team", label: "Ekip çizelgesi", icon: CalendarDays },
        { href: "/today/pool", label: "Vardiya havuzu", icon: Repeat },
        { href: "/today/trades", label: "Vardiya takası", icon: ArrowLeftRight },
        { href: "/today/timeoff", label: "İzin", icon: Palmtree },
        { href: "/today/availability", label: "Müsaitliğim", icon: CalendarX2 },
      ],
    },
    {
      label: "Operasyon",
      items: [
        { href: "/today/tasks", label: "Görevlerim", icon: ListTodo },
        { href: "/today/checklists", label: "Kontrol listeleri", icon: ClipboardCheck },
        { href: "/today/notes", label: "Vardiya defteri", icon: NotebookPen },
        { href: "/today/announcements", label: "Duyurular", icon: Megaphone },
      ],
    },
    {
      label: "Benim",
      items: [
        { href: "/today/hours", label: "Saatlerim", icon: Hourglass },
        ...(extras.tips ? [{ href: "/today/tips", label: "Bahşişim", icon: HandCoins }] : []),
        { href: "/today/training", label: "İş kartları", icon: GraduationCap },
        { href: "/today/thanks", label: "Teşekkürler", icon: HeartHandshake },
        ...(extras.documents ? [{ href: "/today/documents", label: "Belgelerim", icon: FileCheck }] : []),
      ],
    },
  ];
}

export function navFor(me: Access, staff?: StaffExtras): NavGroup[] {
  if (staff) return staffNav(staff);
  return MANAGER_NAV.map((g, i) => {
    const items = g.items.filter(visible(me));
    // Para işi görünmeyen kişiye (pilotta herkese) grupta yalnız ay sonu dökümleri kalır.
    const label = g.label === "Finans" && !items.some((item) => MONEY_PAGES.includes(item.href)) ? "Ay sonu" : g.label;
    return { ...g, label, items: i === 0 && !isOwner(me.roles) ? [...items, MY_SHIFTS_NAV] : items };
  }).filter((g) => g.items.length > 0);
}

// Bağlantının sayfası bu kişiye açık mı? Açamayacağı sayfaya giden satır ve düğme gösterilmez.
export const canOpen = (me: Access, href: string) => navFor(me).some((g) => g.items.some((i) => isActivePath(href.split("?")[0], i.href)));

// Menünün en altındaki sabit satırlar.
const FOOTER_NAV: NavItem[] = [
  { href: "/bize-yaz", label: "Bize yaz", icon: MessageSquare, ownerOnly: true },
  { href: "/settings", label: "Ayarlar", icon: Settings, needs: Permission.Schedule | Permission.TimeClock | Permission.ClockSettings | Permission.Pay | Permission.Reports },
];

// Yönetim işi de olan kişi kendi ekranından panele buradan döner.
const PANEL_NAV: NavItem = { href: "/dashboard", label: "Yönetim paneli", icon: LayoutDashboard };

export const footerNavFor = (me: Access, staff?: StaffExtras): NavItem[] =>
  staff ? (canOpenPanel(me) ? [PANEL_NAV] : []) : FOOTER_NAV.filter(visible(me));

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

export function isActivePath(pathname: string, href: string, exact = false): boolean {
  return pathname === href || !exact && pathname.startsWith(`${href}/`);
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
