"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, IconButton, Modal, ModalBody, ModalFooter, MonthCalendar, MONTHS, SegmentedControl } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatDayRange, formatDayShort } from "@/lib/date";
import { dayPeriod, daysBetween, MAX_DAYS, monthPeriod, periodOf, weekPeriod, type Period, type PeriodKind } from "@/lib/timeclock-view";

const HINT: Record<PeriodKind, string> = {
  day: "Görmek istediğin güne dokun.",
  week: "Haftanın herhangi bir gününe dokun.",
  month: "Görmek istediğin aya dokun.",
  range: "Önce ilk güne, sonra son güne dokun.",
};

/** Puantaj'ın takvimi: gün, hafta, ay ya da iki tarih arası. İlk üçünde dokunmak yeter. */
export default function PeriodPicker({ period, today, onPick, onClose }: { period: Period; today: string; onPick: (p: Period) => void; onClose: () => void }) {
  const [kind, setKind] = useState<PeriodKind>(period.kind);
  const [month, setMonth] = useState((period.to < today ? period.to : today).slice(0, 7));
  const [ends, setEnds] = useState<[string, string | null] | null>(period.kind === "range" ? [period.from, period.to] : null);
  const year = Number(month.slice(0, 4));
  const thisYear = Number(today.slice(0, 4));
  const [a, b] = ends ?? [null, null];
  const chosen = a && b ? periodOf(a, b) : null;
  const tooLong = !!chosen && daysBetween(chosen.from, chosen.to) >= MAX_DAYS;

  function pickDay(day: string) {
    if (kind === "day") onPick(dayPeriod(day));
    else if (kind === "week") onPick(weekPeriod(day));
    else setEnds(a && !b ? [a, day] : [day, null]);
  }

  return (
    <Modal title="Hangi tarihe bakmak istiyorsun?" size="sm" onClose={onClose}>
      <ModalBody>
        <SegmentedControl<PeriodKind>
          label="Ne kadarlık süre"
          value={kind}
          onChange={setKind}
          className="flex w-full *:grow"
          options={[{ value: "day", label: "Gün" }, { value: "week", label: "Hafta" }, { value: "month", label: "Ay" }, { value: "range", label: "İki tarih arası" }]}
        />
        <p className="text-[13px] text-muted">{HINT[kind]}</p>
        {kind === "month" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <IconButton type="button" label="Önceki yıl" onClick={() => setMonth(`${year - 1}${month.slice(4)}`)}><ChevronLeft /></IconButton>
              <span className="text-sm font-medium tabular-nums text-ink">{year}</span>
              <IconButton type="button" label="Sonraki yıl" disabled={year >= thisYear} onClick={() => setMonth(`${year + 1}${month.slice(4)}`)}><ChevronRight /></IconButton>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MONTHS.map((name, i) => {
                const value = `${year}-${String(i + 1).padStart(2, "0")}`;
                const selected = period.kind === "month" && period.from.startsWith(value);
                return (
                  <button
                    key={name}
                    type="button"
                    disabled={value > today.slice(0, 7)}
                    aria-pressed={selected}
                    onClick={() => onPick(monthPeriod(value))}
                    className={cn(
                      "h-12 rounded-lg text-sm text-ink enabled:hover:bg-subtle disabled:text-faint disabled:opacity-60",
                      value === today.slice(0, 7) && "font-semibold ring-1 ring-inset ring-accent",
                      selected && "bg-accent font-semibold enabled:hover:bg-accent",
                    )}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <MonthCalendar
            month={month}
            onMonth={setMonth}
            today={today}
            years={[thisYear - 2, thisYear - 1, thisYear]}
            wholeWeek={kind === "week"}
            weekSelected={(monday) => kind === "week" && period.kind === "week" && monday === period.from}
            daySelected={kind === "week" ? undefined : (day) => (kind === "day" ? period.kind === "day" && day === period.from : day === a || day === b)}
            dayInRange={(day) => kind === "range" && !!chosen && day > chosen.from && day < chosen.to}
            // Haftanın kalanı gelecekte olabilir; başka seçimde ilerideki günün kaydı yoktur.
            dayDisabled={(day) => (kind === "week" ? weekPeriod(day).from > today : day > today)}
            dayLabel={(day) => (kind === "week" ? `${day} haftası` : day)}
            onPick={pickDay}
          />
        )}
        {kind === "range" && tooLong && <p role="alert" className="text-[13px] text-danger-ink">En çok {MAX_DAYS} gün seçebilirsin.</p>}
      </ModalBody>
      {kind === "range" && (
        <ModalFooter>
          <Button type="button" disabled={!chosen || tooLong} onClick={() => chosen && onPick(chosen)}>
            {chosen ? `${formatDayRange(chosen.from, chosen.to)} göster` : a ? `${formatDayShort(a)}, son günü seç` : "İki tarih seç"}
          </Button>
        </ModalFooter>
      )}
    </Modal>
  );
}
