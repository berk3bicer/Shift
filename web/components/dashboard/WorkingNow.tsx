"use client";

import { type CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/date";
import type { TimelineRow } from "@/lib/day-timeline";
import { positionTone } from "@/lib/position-color";
import { useShowMore } from "@/lib/use-show-more";

const SHOWN = 18;
const SHOWN_PHONE = 8;

// Kalabalık vardiya: şu an çalışanlar yan yana. Renk görevi, alt satır ne zaman çıkacağını söyler.
export default function WorkingNow({ rows, now, missing }: { rows: TimelineRow[]; now: number; missing: (row: TimelineRow) => boolean }) {
  const { open, box, reveal } = useShowMore();
  const more = (shown: number) => rows.length - shown;
  return (
    <div ref={box} className="px-5 pb-4 pt-3 max-sm:px-4">
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 @min-[34rem]:grid-cols-3 @min-[60rem]:grid-cols-4">
        {rows.map((row, i) => {
          const bar = row.bars.find((b) => b.start <= now && now < b.end) ?? row.bars[0];
          const absent = missing(row);
          return (
            <li
              key={row.key}
              style={{ "--tone": positionTone(bar.color) } as CSSProperties}
              className={cn("flex min-w-0 items-center gap-2.5 py-1.5", !open && i >= SHOWN_PHONE && "max-sm:hidden", !open && i >= SHOWN && "sm:hidden")}
            >
              <Avatar name={row.name} toned />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium leading-[18px] text-ink wrap-anywhere">{row.name}</span>
                <span className={cn("block text-xs leading-4 tabular-nums", absent ? "font-medium text-danger-ink" : "text-muted")}>
                  {absent ? "Giriş yapmadı" : <><span className="text-tone-ink">{bar.position}</span>, {formatTime(bar.shift.endTime)}</>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {!open && more(SHOWN_PHONE) > 0 && (
        <button
          type="button"
          onClick={reveal}
          className={cn("mt-1 flex h-10 items-center gap-2 text-[13px] font-medium text-muted transition-colors hover:text-ink", more(SHOWN) <= 0 && "sm:hidden")}
        >
          <ChevronDown aria-hidden="true" className="size-4" />
          <span className="sm:hidden">{more(SHOWN_PHONE)} kişi daha</span>
          <span className="max-sm:hidden">{more(SHOWN)} kişi daha</span>
        </button>
      )}
    </div>
  );
}
