import type { ReactNode } from "react";
import clsx from "clsx";
import {
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  Clock,
  FileCheck,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  ListTodo,
  Banknote,
  Megaphone,
  MonitorSmartphone,
  NotebookPen,
  Palmtree,
  Settings,
  Sheet,
  Thermometer,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import ShiftleMark from "../ShiftleMark";
import { OPERATIONS_ONLY } from "@/lib/pilot";

// Gerçek panelin (web/components/shell/nav.ts) daraltılmış kenar menüsü + tarayıcı çerçevesi.
// Statik; `active` hangi menü öğesinin beyaz hapla vurgulanacağını seçer.

export type NavLabel =
  | "Ana Sayfa"
  | "Çizelge"
  | "Ekip"
  | "Puantaj"
  | "Şube Ekranı"
  | "İzinler"
  | "Müsaitlik"
  | "Belgeler"
  | "Eğitim ve Beceri"
  | "Nabız ve Takdir"
  | "Görevler"
  | "Kontrol Listeleri"
  | "Hijyen Defteri"
  | "Vardiya Defteri"
  | "Duyurular"
  | "Bordro"
  | "Avans ve Ek Ödeme"
  | "Puantaj Cetveli"
  | "Raporlar"
  | "Ayarlar";

const ALL_NAV: { label?: string; items: { label: NavLabel; icon: LucideIcon }[] }[] = [
  { items: [{ label: "Ana Sayfa", icon: LayoutDashboard }, { label: "Çizelge", icon: CalendarDays }] },
  {
    label: "Ekip",
    items: [
      { label: "Ekip", icon: Users },
      { label: "Puantaj", icon: Clock },
      { label: "Şube Ekranı", icon: MonitorSmartphone },
      { label: "İzinler", icon: Palmtree },
      { label: "Müsaitlik", icon: CalendarClock },
      { label: "Belgeler", icon: FileCheck },
      { label: "Eğitim ve Beceri", icon: GraduationCap },
      { label: "Nabız ve Takdir", icon: HeartHandshake },
    ],
  },
  {
    label: "Operasyon",
    items: [
      { label: "Görevler", icon: ListTodo },
      { label: "Kontrol Listeleri", icon: ClipboardCheck },
      { label: "Hijyen Defteri", icon: Thermometer },
      { label: "Vardiya Defteri", icon: NotebookPen },
      { label: "Duyurular", icon: Megaphone },
    ],
  },
  {
    label: "Finans",
    items: [
      { label: "Bordro", icon: Wallet },
      { label: "Avans ve Ek Ödeme", icon: Banknote },
      { label: "Puantaj Cetveli", icon: Sheet },
      { label: "Raporlar", icon: ChartColumn },
    ],
  },
];

// Pilot modunda panelde olmayan sayfalar kenar çubuğunda da yoktur.
const PILOT_HIDDEN_NAV = new Set<string>(["Belgeler", "Bordro", "Avans ve Ek Ödeme"]);
const NAV = OPERATIONS_ONLY ? ALL_NAV.map((g) => ({ ...g, items: g.items.filter((it) => !PILOT_HIDDEN_NAV.has(it.label)) })) : ALL_NAV;

function Item({ label, icon: Icon, active }: { label: NavLabel; icon: LucideIcon; active: boolean }) {
  return (
    <div
      className={clsx(
        "flex min-h-7 items-center gap-2 rounded-md px-2 py-0.5 text-[11px] font-medium leading-[13px]",
        active ? "bg-white text-[#1c1713] shadow-[var(--shadow-chip)] ring-1 ring-[#1c1713]/[0.07]" : "text-[#3a322b]",
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.85} className={clsx("size-[14px] shrink-0", active ? "text-[#1c1713]" : "text-muted")} />
      <span className="min-w-0">{label}</span>
    </div>
  );
}

export default function PanelFrame({
  active,
  children,
  className,
  label = "Shiftle yönetim paneli ekran görüntüsü",
  interactive = false,
}: {
  active: NavLabel;
  children: ReactNode;
  className?: string;
  /** Ekran okuyucu için tek açıklama; içerik dekoratiftir. */
  label?: string;
  /** İçerik gerçekten kullanılabilir (etkileşimli deneme): ekran okuyucudan gizlenmez. */
  interactive?: boolean;
}) {
  const low = NAV[3].items.some((it) => it.label === active);
  return (
    <div
      role={interactive ? "group" : "img"}
      aria-label={label}
      className={clsx(
        "@container/panel overflow-hidden rounded-2xl bg-white font-sans shadow-frame ring-1 ring-line",
        className,
      )}
    >
      {/* Üst başlık çubuğu */}
      <div aria-hidden="true" className="flex h-8 items-center gap-3 border-b border-line bg-[#faf8f5] px-3">
        <span className="flex gap-1.5">
          <span className="size-2 rounded-full bg-line-strong" />
          <span className="size-2 rounded-full bg-line-strong" />
          <span className="size-2 rounded-full bg-line-strong" />
        </span>
        <span className="mx-auto flex h-5 w-full max-w-[220px] items-center justify-center rounded-md bg-white text-[10px] text-muted ring-1 ring-line">
          app.shiftle.com.tr
        </span>
        <span className="hidden w-[42px] sm:block" />
      </div>
      <div aria-hidden={interactive ? undefined : true} className={clsx("flex", !interactive && "select-none")}>
        {/* Kenar menü yalnız geniş çerçevede (çerçevenin kendi genişliği, ekranınki değil). */}
        <aside aria-hidden="true" className="relative hidden min-h-88 w-[148px] shrink-0 select-none overflow-clip border-r border-line bg-[#f4f1ec] @min-[52rem]:block">
          {/* Menü çerçeveyi uzatmaz; altta kalan sayfa seçiliyse menü o kısma kaymış görünür. */}
          <div className={clsx("absolute inset-0 overflow-clip", low ? "mask-t-from-[calc(100%-1.75rem)]" : "mask-b-from-[calc(100%-1.75rem)]")}>
          <div className={clsx("absolute inset-x-0 p-2.5", low ? "bottom-0" : "top-0")}>
          <div className="mb-3 flex items-center gap-2 px-1">
            <ShiftleMark className="size-5" />
            <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#1c1713]">Shiftle</span>
          </div>
          <div className="space-y-2.5">
            {NAV.map((g, i) => (
              <div key={g.label ?? i}>
                {g.label && <p className="mb-1 px-2 text-[10px] font-medium text-muted">{g.label}</p>}
                <div className="space-y-px">
                  {g.items.map((it) => (
                    <Item key={it.label} {...it} active={it.label === active} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="pt-3">
            <Item label="Ayarlar" icon={Settings} active={false} />
          </div>
          </div>
          </div>
        </aside>
        <div className="min-w-0 flex-1 bg-[#faf8f5] p-3 sm:p-4">{children}</div>
      </div>
    </div>
  );
}
