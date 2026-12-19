import { CalendarClock, CalendarDays, ChevronRight, Clock, House, ListChecks, ListTodo, Palmtree, Repeat, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import { Card, Pill } from "./parts";

const QUICK: { t: string; d: string; icon: LucideIcon }[] = [
  { t: "Vardiya havuzu", d: "Vardiya bırak ya da al", icon: Repeat },
  { t: "İzin talebi", d: "Yeni talep oluştur", icon: CalendarClock },
  { t: "Görevlerim", d: "Sana atanan işler", icon: ListChecks },
];

const TABS: { l: string; icon: LucideIcon }[] = [
  { l: "Bugün", icon: House },
  { l: "Vardiyalar", icon: CalendarDays },
  { l: "Giriş/Çıkış", icon: Clock },
  { l: "Görevler", icon: ListTodo },
  { l: "İzin", icon: Palmtree },
];

/** Personel PWA "Bugün" ekranı (web/app/(staff)/today). PhoneFrame içinde kullan. */
export default function StaffTodayScreen() {
  return (
    <div className="flex min-h-[540px] flex-col pt-9">
      <div className="flex-1 space-y-3 px-3.5 pb-3">
        <div>
          <p className="text-[18px] font-semibold leading-tight tracking-[-0.02em] text-[#1c1713]">İyi günler, Elif</p>
          <p className="mt-0.5 text-[11px] text-muted">11 Aralık Cuma</p>
        </div>
        <Card className="space-y-2.5 p-3.5">
          <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-[#7f756a]">Bugünkü vardiyan</p>
          <div>
            <p className="text-[22px] font-semibold tabular-nums leading-none text-[#1c1713]">08:00 – 16:00</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
              <span className="size-2 rounded-full bg-pos-barista" />
              Barista
            </p>
            <div className="mt-2"><Pill tone="ok">Yayınlandı</Pill></div>
          </div>
          <span className="flex h-9 w-full items-center justify-center rounded-lg bg-[#2e1e16] text-[12px] font-medium text-[#fbf4ea]">
            Giriş / çıkış yap
          </span>
        </Card>
        <Card>
          <ul className="divide-y divide-line">
            {QUICK.map((q) => (
              <li key={q.t} className="flex items-center gap-2.5 px-3 py-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-[#f5f2ee] text-muted">
                  <q.icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium text-[#1c1713]">{q.t}</span>
                  <span className="block text-[10px] text-muted">{q.d}</span>
                </span>
                <ChevronRight className="size-3.5 text-[#7f756a]" />
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="grid grid-cols-5 border-t border-line bg-white px-1 pb-2 pt-1.5">
        {TABS.map((t, i) => (
          <span key={t.l} className={clsx("flex flex-col items-center gap-0.5 text-[9px] font-medium", i === 0 ? "text-[#1c1713]" : "text-[#7f756a]")}>
            <t.icon className="size-4" strokeWidth={i === 0 ? 2.2 : 1.8} />
            {t.l}
          </span>
        ))}
      </div>
    </div>
  );
}
