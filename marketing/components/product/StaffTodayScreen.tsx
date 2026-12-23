import type { ReactNode } from "react";
import {
  ArrowRightLeft, CalendarDays, CalendarPlus, CalendarX2, ClipboardCheck, Clock, GraduationCap, Hourglass,
  House, ListChecks, ListTodo, Megaphone, NotebookPen, Palmtree, Repeat, type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import { Card, toneStyle } from "./parts";

const TABS: { l: string; icon: LucideIcon }[] = [
  { l: "Bugün", icon: House },
  { l: "Vardiyalar", icon: CalendarDays },
  { l: "Giriş/Çıkış", icon: Clock },
  { l: "Görevler", icon: ListTodo },
  { l: "İzin", icon: Palmtree },
];
const MENU: [string, LucideIcon][] = [
  ["Saatlerim", Hourglass], ["Vardiya havuzu", Repeat],
  ["Vardiya takası", ArrowRightLeft], ["İzin talebi", CalendarPlus],
  ["Müsaitliğim", CalendarX2], ["Görevlerim", ListChecks],
  ["Kontrol listeleri", ClipboardCheck], ["Vardiya defteri", NotebookPen],
  ["Duyurular", Megaphone], ["İş kartları", GraduationCap],
];

/** Personel telefon ekranlarının ortak kabı: sabit yükseklik, altta sekme çubuğu (web StaffTabBar). */
export function StaffShell({ tab, title, sub, children }: { tab: string; title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex h-[560px] flex-col overflow-clip pt-9">
      <div className="flex-1 space-y-3 px-3.5 pb-3">
        <div>
          <p className="text-[19px] font-semibold leading-tight tracking-[-0.02em] text-[#1c1713]">{title}</p>
          {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
        </div>
        {children}
      </div>
      <div className="grid grid-cols-5 border-t border-line bg-white px-1 pb-2">
        {TABS.map((t) => (
          <span key={t.l} className={clsx("relative flex flex-col items-center gap-0.5 pt-2 text-[10px] tracking-[-0.02em]", t.l === tab ? "font-semibold text-[#1c1713]" : "text-[#6b635a]")}>
            {t.l === tab && <span className="absolute top-0 h-0.5 w-6 rounded-full bg-crema" />}
            <t.icon className="size-4" strokeWidth={t.l === tab ? 2.2 : 1.8} />
            {t.l}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Personel PWA "Bugün" ekranı (web/app/(staff)/today). PhoneFrame içinde kullan. */
export default function StaffTodayScreen() {
  return (
    <StaffShell tab="Bugün" title="Günaydın, Elif" sub="11 Aralık Cuma">
      <Card className="p-3.5">
        <p className="text-[11px] text-muted">Bugünkü vardiyan</p>
        <p className="mt-1.5 text-[22px] font-semibold tabular-nums leading-none text-[#1c1713]">08:00 – 16:00</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
          <span className="size-2 rounded-full bg-tone" style={toneStyle("Barista")} /> Barista
        </p>
        <span className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#2e1e16] text-[13px] font-medium text-[#fbf4ea]">
          <Clock className="size-3.5" /> Giriş / çıkış yap
        </span>
      </Card>
      <Card className="grid grid-cols-2 overflow-hidden">
        {MENU.map(([label, Icon], i) => (
          <span key={label} className={clsx("flex h-11 items-center gap-2 px-2.5 text-[11px] font-medium tracking-[-0.01em] text-[#1c1713]", i % 2 && "border-l border-line", i > 1 && "border-t border-line")}>
            <Icon className="size-3.5 shrink-0 text-muted" /> {label}
          </span>
        ))}
      </Card>
    </StaffShell>
  );
}
