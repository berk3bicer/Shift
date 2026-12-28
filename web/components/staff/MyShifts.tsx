"use client";

import { useState } from "react";
import { ArrowLeftRight, Repeat } from "lucide-react";
import MyWeekCard from "@/components/staff/MyWeekCard";
import { ButtonLink, Modal, ModalBody, ModalFooter } from "@/components/ui";
import { addDaysIso, formatDayLong } from "@/lib/date";
import type { DayAxis } from "@/lib/day-board";
import type { MyWeek } from "@/lib/my-weeks";
import { positionTone } from "@/lib/position-color";
import { hasStarted, hoursText } from "@/lib/shift-swap";
import { ShiftStatus, type MyPoolOfferDto, type ShiftDto } from "@/lib/types";

const WEEK_TITLES = ["Bu hafta", "Gelecek hafta"];

// "Vardiyalar > Benim": haftalar ve dokunulan vardiyanın küçük penceresi (havuza bırak, takas öner).
export default function MyShifts({
  weeks,
  axis,
  today,
  now,
  monday,
  offers,
  poolClosed,
  branches,
}: {
  weeks: MyWeek[];
  axis: DayAxis;
  today: string;
  now: string;
  monday: string;
  offers: MyPoolOfferDto[];
  poolClosed: boolean;
  branches: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState<ShiftDto | null>(null);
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
          pick={{ selectedId: open?.id ?? null, onPick: setOpen }}
        />
      ))}
      {open && (
        <ShiftSheet
          shift={open}
          now={now}
          offer={offers.find((o) => o.shiftId === open.id)}
          poolClosed={poolClosed}
          branch={branches.find((b) => b.id === open.branchId)?.name ?? null}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function ShiftSheet({
  shift,
  now,
  offer,
  poolClosed,
  branch,
  onClose,
}: {
  shift: ShiftDto;
  now: string;
  offer: MyPoolOfferDto | undefined;
  poolClosed: boolean;
  branch: string | null;
  onClose: () => void;
}) {
  const upcoming = !hasStarted(shift, now);
  const inPool = upcoming && (!!offer || shift.status === ShiftStatus.UpForGrabs);
  const movable = upcoming && !inPool && (shift.status === ShiftStatus.Published || shift.status === ShiftStatus.Filled);
  return (
    <Modal size="sm" title={formatDayLong(shift.startTime)} onClose={onClose}>
      <ModalBody className="space-y-2">
        <p className="text-title tabular-nums text-ink">{hoursText(shift)}</p>
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(shift.positionColor) }} />
          <span className="min-w-0 break-words">
            {shift.positionName}
            {branch && `, ${branch}`}
          </span>
        </p>
        {shift.notes && <p className="whitespace-pre-line break-words text-sm text-muted">Not: {shift.notes}</p>}
        {inPool && (
          <p className="text-sm font-medium text-ink">
            {offer?.awaitingApproval ? "Havuza bırakma talebin yönetici onayında." : "Havuzda, biri alana kadar senin."}
          </p>
        )}
      </ModalBody>
      {inPool && (
        <ModalFooter>
          <ButtonLink href="/today/pool?bolum=birak" size="lg" leftIcon={<Repeat />}>
            Havuzu aç
          </ButtonLink>
        </ModalFooter>
      )}
      {movable && (
        <ModalFooter>
          <ButtonLink href={`/today/trades?vardiya=${shift.id}`} variant="secondary" size="lg" leftIcon={<ArrowLeftRight />}>
            Takas öner
          </ButtonLink>
          {shift.status === ShiftStatus.Published && !poolClosed && (
            <ButtonLink href={`/today/pool?vardiya=${shift.id}`} size="lg" leftIcon={<Repeat />}>
              Havuza bırak
            </ButtonLink>
          )}
        </ModalFooter>
      )}
    </Modal>
  );
}
