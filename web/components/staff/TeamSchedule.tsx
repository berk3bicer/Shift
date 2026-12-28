"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, RotateCwSquare, X } from "lucide-react";
import type { ShiftDto, TeamScheduleDto } from "@/lib/types";
import { addDaysIso, formatDayRange, weekDays } from "@/lib/date";
import { buildScheduleGrid, type GridRow } from "@/lib/schedule-grid";
import { Button, ButtonLink, Card, EmptyState, IconTile, Select } from "@/components/ui";
import DayAgenda from "@/components/schedule/DayAgenda";
import ShiftBlock from "@/components/schedule/ShiftBlock";
import ShiftCard from "@/components/schedule/ShiftCard";
import TeamWeekTable from "./TeamWeekTable";

const SIDEWAYS_PHONE = "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)";

type Hrefs = { prev: string; next: string; current: string | null };

// Personelin gördüğü ekip çizelgesi, salt okunur. Dik telefonda yöneticinin telefondaki gün görünümü;
// yan çevrilince (ya da düğmeyle) haftanın tamamı, yöneticinin tablosunun aynısı.
export default function TeamSchedule({ team, weekStart, todayStr, meId, branch, branches, hrefs }: {
  team: TeamScheduleDto;
  weekStart: string;
  todayStr: string;
  meId: string;
  branch: { id: string; name: string };
  branches: { id: string; name: string; href: string }[];
  hrefs: Hrefs;
}) {
  const router = useRouter();
  const [whole, setWhole] = useState(false);
  const days = weekDays(weekStart);
  const grid = buildScheduleGrid({ ...team, days: days.map((d) => d.iso) });
  const home = new Map(team.people.map((p) => [p.id, p.positionId]));
  const label = formatDayRange(weekStart, addDaysIso(weekStart, 6));

  // Telefon yan çevrilince haftanın tamamı açılır, dikleşince gün görünümüne dönülür.
  useEffect(() => {
    const sideways = window.matchMedia(SIDEWAYS_PHONE);
    const follow = () => setWhole(sideways.matches);
    const first = sideways.matches ? setTimeout(follow, 0) : undefined;
    sideways.addEventListener("change", follow);
    return () => {
      clearTimeout(first);
      sideways.removeEventListener("change", follow);
    };
  }, []);

  // Kişi o gün kendi görevinden başka bir işteyse kartta yazar (tablodaki kuralın aynısı).
  const elsewhere = (s: ShiftDto) => (s.userId && home.get(s.userId) && home.get(s.userId) !== s.positionId ? s.positionName : undefined);
  const block = (s: ShiftDto, row: GridRow | null) => {
    const mine = s.userId === meId;
    return <ShiftBlock shift={s} title={mine ? "Sen" : row?.name ?? s.positionName} position={elsewhere(s)} mine={mine} />;
  };
  const card = (s: ShiftDto, row: GridRow | null) => <ShiftCard key={s.id} dense shift={s} title={row ? undefined : s.positionName} position={elsewhere(s)} />;

  const week = (
    <div role="group" aria-label="Hafta" className="-ml-2.5 flex items-center">
      <ButtonLink href={hrefs.prev} variant="ghost" iconOnly aria-label="Önceki hafta"><ChevronLeft /></ButtonLink>
      <span className="px-1 text-lg font-semibold tabular-nums tracking-[-0.01em] text-ink">{label}</span>
      <ButtonLink href={hrefs.next} variant="ghost" iconOnly aria-label="Sonraki hafta"><ChevronRight /></ButtonLink>
    </div>
  );

  return (
    <div>
      {branches.length > 1 && (
        <Select aria-label="Şube" wrapperClassName="mb-2 panel:max-w-xs" value={branch.id} onChange={(e) => router.push(branches.find((b) => b.id === e.target.value)!.href)}>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      )}
      <div className="flex min-h-11 items-center justify-between gap-2 panel:mb-3 panel:justify-start">
        {week}
        {hrefs.current && <ButtonLink href={hrefs.current} variant="secondary" size="sm">Bu hafta</ButtonLink>}
      </div>

      {team.shifts.length === 0 ? (
        <EmptyState bordered className="mt-3" icon={<CalendarDays />} title={`${label} için yayınlanmış vardiya yok`} description="Yönetici haftayı yayınlayınca ekibin çizelgesi burada görünür." />
      ) : (
        <>
          {/* Panelde haftanın tamamı sayfada durur, ayrıca açmak gerekmez. */}
          <Card className="hidden overflow-x-auto panel:block">
            <TeamWeekTable grid={grid} days={days} todayStr={todayStr} meId={meId} renderCard={card} />
          </Card>
          <div className="panel:hidden">
            <button
              type="button"
              onClick={() => setWhole(true)}
              className="mb-4 mt-2 flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left shadow-card transition-[scale,background-color] duration-150 hover:bg-subtle active:scale-[0.98] motion-reduce:active:scale-100"
            >
              <IconTile><RotateCwSquare /></IconTile>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">Haftanın tamamını gör</span>
                <span className="block text-[13px] text-muted touch:hidden">Yedi gün tek tabloda</span>
                <span className="block text-[13px] text-muted desk:hidden">Telefonu yan çevirince de açılır</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
            </button>
            <DayAgenda key={`${branch.id}-${weekStart}`} grid={grid} days={days} todayStr={todayStr} renderShift={block} />
          </div>
        </>
      )}

      {whole && (
        <WholeWeek label={label} onClose={() => setWhole(false)}>
          {/* Hafta satırı tabloyla kayar, yer açılır; günler ve kapatma düğmesi hep üstte durur. */}
          <div className="sticky left-0 flex items-center justify-between gap-3 border-b border-line pl-3 pr-2">
            {week}
            <span className="truncate text-[13px] text-muted">
              {team.shifts.length === 0 ? "Yayınlanmış vardiya yok" : branches.length > 1 && branch.name}
            </span>
          </div>
          <TeamWeekTable
            grid={grid}
            days={days}
            todayStr={todayStr}
            meId={meId}
            renderCard={card}
            corner={
              <Button type="button" variant="ghost" size="sm" fullWidth leftIcon={<X />} onClick={() => setWhole(false)} className="h-9! justify-start! rounded-none! px-2!">
                Kapat
              </Button>
            }
          />
        </WholeWeek>
      )}
    </div>
  );
}

// Bütün ekranı kaplar. Telefon dik tutuluyorsa içerik yan çizilir (globals.css → .ui-sideways):
// ekran dönmesi kilitli telefonda da kişi telefonu çevirince tablo düz durur.
function WholeWeek({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) {
      dialog.showModal();
      scroller.current?.focus({ preventScroll: true }); // yoksa ilk düğmeye odak halkası çizilir
    }
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={`Haftanın tamamı, ${label}`}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      // Android'de geri tuşu cancel sormadan da kapatabilir; durum açık kalırsa düğme bir daha açmaz.
      onClose={() => { if (ref.current && !ref.current.open) onClose(); }}
      className="ui-sideways"
    >
      <div className="ui-sideways-stage">
        <div ref={scroller} tabIndex={-1} className="min-h-0 flex-1 overflow-auto overscroll-contain pb-3 outline-none!">{children}</div>
      </div>
    </dialog>
  );
}
