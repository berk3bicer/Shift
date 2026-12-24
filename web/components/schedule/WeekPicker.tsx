"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button, IconButton, Modal, ModalBody, Select } from "@/components/ui";
import { addDaysIso, mondayOf } from "@/lib/date";
import { cn } from "@/lib/cn";

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const monthStart = (year: number, month: number) => new Date(Date.UTC(year, month, 1));

/** Ay görünümünden hafta seçimi: bir güne tıklayınca o günün haftası açılır. */
export default function WeekPicker({ weekStartIso, todayIso, label, plain = false }: { weekStartIso: string; todayIso: string; label: string; /** Telefonda başlık gibi durur, simgesiz. */ plain?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // Haftanın perşembesi hangi aydaysa o ay açılır.
  const anchor = addDaysIso(weekStartIso, 3);
  const [view, setView] = useState({ year: Number(anchor.slice(0, 4)), month: Number(anchor.slice(5, 7)) - 1 });

  const first = monthStart(view.year, view.month);
  const gridStart = mondayOf(first);
  const lead = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const weeks = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDaysIso(gridStart, w * 7 + d)),
  );
  const thisYear = Number(todayIso.slice(0, 4));
  const years = [...new Set([thisYear - 2, thisYear - 1, thisYear, thisYear + 1, view.year])].sort();

  function move(delta: number) {
    const next = monthStart(view.year, view.month + delta);
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }

  function pick(dayIso: string) {
    setOpen(false);
    router.push(`/schedule?week=${mondayOf(new Date(`${dayIso}T00:00:00Z`))}`);
  }

  return (
    <>
      <Button type="button" variant="ghost" className={plain ? "px-1!" : undefined} leftIcon={plain ? undefined : <CalendarDays />} onClick={() => setOpen(true)} title="Hafta seç">
        <span className={cn("tabular-nums text-ink", plain && "text-lg font-semibold tracking-[-0.01em]")}>{label}</span>
      </Button>
      {open && (
        <Modal title="Hafta seç" size="sm" onClose={() => setOpen(false)}>
          <ModalBody>
            <div className="flex items-center gap-1.5">
              <IconButton type="button" label="Önceki ay" onClick={() => move(-1)}>
                <ChevronLeft />
              </IconButton>
              <Select aria-label="Ay" value={view.month} onChange={(e) => setView({ ...view, month: Number(e.target.value) })}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i}>{m}</option>
                ))}
              </Select>
              <Select aria-label="Yıl" wrapperClassName="w-28! shrink-0" value={view.year} onChange={(e) => setView({ ...view, year: Number(e.target.value) })}>
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </Select>
              <IconButton type="button" label="Sonraki ay" onClick={() => move(1)}>
                <ChevronRight />
              </IconButton>
            </div>

            <div>
              <div aria-hidden="true" className="grid grid-cols-7 pb-1 text-center text-xs text-faint">
                {DAYS.map((d) => <span key={d}>{d}</span>)}
              </div>
              <div className="space-y-0.5">
                {weeks.map((week) => (
                  <div
                    key={week[0]}
                    className={cn("grid grid-cols-7 rounded-lg", week[0] === weekStartIso ? "bg-accent-soft" : "hover:bg-subtle")}
                  >
                    {week.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => pick(day)}
                        aria-label={`${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} haftasını aç`}
                        aria-current={day === todayIso ? "date" : undefined}
                        className={cn(
                          "h-10 rounded-lg text-sm tabular-nums hover:ring-1 hover:ring-inset hover:ring-line-strong",
                          Number(day.slice(5, 7)) - 1 === view.month ? "text-ink" : "text-faint",
                          day === todayIso && "font-semibold ring-1 ring-inset ring-accent",
                        )}
                      >
                        {Number(day.slice(8, 10))}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </ModalBody>
        </Modal>
      )}
    </>
  );
}
