"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Button, Modal, ModalBody, MonthCalendar } from "@/components/ui";
import { addDaysIso, mondayOf } from "@/lib/date";
import { cn } from "@/lib/cn";

/** Ay görünümünden hafta seçimi: bir güne tıklayınca o günün haftası açılır. */
export default function WeekPicker({ weekStartIso, todayIso, label, plain = false }: { weekStartIso: string; todayIso: string; label: string; /** Telefonda başlık gibi durur, simgesiz. */ plain?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // Haftanın perşembesi hangi aydaysa o ay açılır.
  const [month, setMonth] = useState(addDaysIso(weekStartIso, 3).slice(0, 7));
  const thisYear = Number(todayIso.slice(0, 4));

  return (
    <>
      <Button type="button" variant="ghost" className={plain ? "px-1!" : undefined} leftIcon={plain ? undefined : <CalendarDays />} onClick={() => setOpen(true)} title="Hafta seç">
        <span className={cn("tabular-nums text-ink", plain && "text-lg font-semibold tracking-[-0.01em]")}>{label}</span>
      </Button>
      {open && (
        <Modal title="Hafta seç" size="sm" onClose={() => setOpen(false)}>
          <ModalBody>
            <MonthCalendar
              month={month}
              onMonth={setMonth}
              today={todayIso}
              years={[thisYear - 2, thisYear - 1, thisYear, thisYear + 1]}
              wholeWeek
              weekSelected={(monday) => monday === weekStartIso}
              dayLabel={(day) => `${day} haftasını aç`}
              onPick={(day) => {
                setOpen(false);
                router.push(`/schedule?week=${mondayOf(new Date(`${day}T00:00:00Z`))}`);
              }}
            />
          </ModalBody>
        </Modal>
      )}
    </>
  );
}
