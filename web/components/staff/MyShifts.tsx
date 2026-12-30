"use client";

import MyWeekCard from "@/components/staff/MyWeekCard";
import { addDaysIso } from "@/lib/date";
import type { DayAxis } from "@/lib/day-board";
import type { MyWeek } from "@/lib/my-weeks";

const WEEK_TITLES = ["Bu hafta", "Gelecek hafta"];

// "Vardiyalar > Benim": haftalar; vardiyaya dokununca sayfası açılır.
export default function MyShifts({ weeks, axis, today, now, monday }: {
  weeks: MyWeek[];
  axis: DayAxis;
  today: string;
  now: string;
  monday: string;
}) {
  return (
    <div className="space-y-4 panel:xl:grid panel:xl:grid-cols-2 panel:xl:items-start panel:xl:space-y-0 panel:xl:gap-4">
      {weeks.map((week) => (
        <MyWeekCard
          key={week.start}
          week={week}
          axis={axis}
          title={WEEK_TITLES.find((_, i) => addDaysIso(monday, i * 7) === week.start) ?? null}
          today={today}
          now={now}
          hrefOf={(s) => `/today/shifts/${s.id}`}
        />
      ))}
    </div>
  );
}
