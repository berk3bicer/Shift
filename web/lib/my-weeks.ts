import { addDaysIso, shiftDay } from "./date";
import { TimeOffStatus, type ShiftDto, type TimeOffRequestDto } from "./types";

// Personelin "Vardiyalarım" ekranı: haftalar ve günleri. Bu hafta ile gelecek hafta hep görünür
// (boşsa da bilinsin), sonrakiler yalnız yayınlanmış vardiya varsa.

export interface MyDay {
  iso: string;
  shifts: ShiftDto[];
  onLeave: boolean;
}

export interface MyWeek {
  start: string;
  end: string;
  hasShifts: boolean;
  days: MyDay[];
}

export function myWeeks(shifts: ShiftDto[], timeOff: TimeOffRequestDto[], monday: string, count = 4): MyWeek[] {
  const sorted = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const approved = timeOff.filter((t) => t.status === TimeOffStatus.Approved);
  return Array.from({ length: count }, (_, w) => {
    const start = addDaysIso(monday, w * 7);
    const days = Array.from({ length: 7 }, (_, d): MyDay => {
      const iso = addDaysIso(start, d);
      return {
        iso,
        shifts: sorted.filter((s) => shiftDay(s.startTime) === iso),
        onLeave: approved.some((t) => t.startDate.slice(0, 10) <= iso && t.endDate.slice(0, 10) >= iso),
      };
    });
    return { start, end: addDaysIso(start, 6), hasShifts: days.some((d) => d.shifts.length > 0), days };
  }).filter((week, w) => w < 2 || week.hasShifts);
}
