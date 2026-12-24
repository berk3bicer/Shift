import type { ReactNode } from "react";
import {
  ArrowRightLeft, Bell, CalendarDays, CalendarX2, ChevronRight, ClipboardCheck, Clock, GraduationCap, HeartHandshake,
  Hourglass, House, ListTodo, LogOut, Megaphone, NotebookPen, Palmtree, Repeat, type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import ShiftleMark from "../ShiftleMark";
import Wordmark from "../Wordmark";
import { Card, toneStyle } from "./parts";

const TABS: { l: string; icon: LucideIcon }[] = [
  { l: "Bugün", icon: House },
  { l: "Vardiyalar", icon: CalendarDays },
  { l: "Giriş/Çıkış", icon: Clock },
  { l: "Görevler", icon: ListTodo },
  { l: "İzin", icon: Palmtree },
];
const TILES: [string, LucideIcon][] = [
  ["Saatlerim", Hourglass], ["Vardiya havuzu", Repeat], ["Vardiya takası", ArrowRightLeft],
  ["Müsaitliğim", CalendarX2], ["Kontrol listeleri", ClipboardCheck], ["Vardiya defteri", NotebookPen],
  ["Duyurular", Megaphone], ["İş kartları", GraduationCap], ["Teşekkürler", HeartHandshake],
];

/** Personel telefon ekranlarının ortak kabı: sabit yükseklik, üstte marka, altta sekme çubuğu (web (staff)/layout). */
export function StaffShell({ tab, title, sub, actions, children }: { tab: string; title: string; sub?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-[600px] flex-col overflow-clip text-[#1c1713]">
      <div className="flex shrink-0 items-center justify-between border-b border-line bg-white px-3.5 pb-2 pt-7">
        <span className="flex items-center gap-1.5"><ShiftleMark className="size-[18px]" /><Wordmark className="text-[13px]" /></span>
        <span className="flex items-center gap-3 text-[#3a322b]">
          <span className="relative"><Bell className="size-3.5" /><span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-crema" /></span>
          <LogOut className="size-3.5 text-muted" />
        </span>
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-clip px-3.5 pt-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[19px] font-semibold leading-tight tracking-[-0.02em]">{title}</p>
            {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
          </div>
          {actions}
        </div>
        {children}
      </div>
      <div className="grid shrink-0 grid-cols-5 border-t border-line bg-white px-1 pb-2 pt-1.5">
        {TABS.map((t) => (
          <span key={t.l} className={clsx("flex flex-col items-center gap-0.5 whitespace-nowrap text-[10px] tracking-[-0.02em] max-[22rem]:text-[9px] max-[22rem]:tracking-[-0.04em]", t.l === tab ? "font-semibold" : "text-[#6b635a]")}>
            <span className={clsx("flex h-[22px] w-10 items-center justify-center rounded-full", t.l === tab && "bg-[#2e1e16] text-[#fbf4ea]")}>
              <t.icon className="size-4" strokeWidth={1.8} />
            </span>
            {t.l}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Personel PWA "Bugün" ekranı (web/app/(staff)/today). PhoneFrame içinde kullan. Örnek saat 11:00. */
export default function StaffTodayScreen() {
  return (
    <StaffShell tab="Bugün" title="Günaydın, Elif" sub="11 Aralık Cuma">
      <div style={toneStyle("Barista")} className="rounded-xl bg-tone p-3.5 text-white shadow-frame">
        <p className="flex justify-between text-[11px] font-medium">Bugünkü vardiyan <span className="font-normal">Barista</span></p>
        <p className="mt-1.5 text-[32px] font-semibold leading-none tracking-[-0.035em] tabular-nums">08:00–16:00</p>
        <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/25"><span className="block h-full w-[37.5%] rounded-full bg-white" /></span>
        <p className="mt-1.5 flex justify-between gap-2 whitespace-nowrap text-[10.5px] tracking-[-0.01em] tabular-nums">
          Bitmesine 5 sa var <span className="font-medium">İçeridesin, giriş 08:00</span>
        </p>
        <span className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white text-[12.5px] font-medium text-[#1c1713]">
          <Clock className="size-3.5" /> Giriş / çıkış yap
        </span>
      </div>
      <Card className="flex h-9 items-center gap-2 px-3 text-[11.5px]">
        <span className="size-2 rounded-full bg-tone" style={toneStyle("Barista")} />
        <span className="text-muted">Sıradaki</span>
        <span className="flex-1 font-medium tabular-nums">Yarın, 08:00–16:00</span>
        <ChevronRight className="size-3.5 text-muted" />
      </Card>
      <div className="grid grid-cols-3 gap-1.5">
        {TILES.map(([label, Icon]) => (
          <Card key={label} className="flex h-[74px] flex-col justify-between p-2 text-[11px] font-medium leading-[1.15] tracking-[-0.01em]">
            <span className="flex size-6 items-center justify-center rounded-md bg-crema-soft text-crema-ink"><Icon className="size-3.5" strokeWidth={1.8} /></span>
            {label}
          </Card>
        ))}
      </div>
    </StaffShell>
  );
}
