import type { CSSProperties } from "react";
import { Info, TriangleAlert } from "lucide-react";
import type { OpenCoverDto, ShiftDto } from "@/lib/types";
import { cardFont } from "@/lib/card-font";
import { formatTime } from "@/lib/date";
import { isLightTone, positionTone } from "@/lib/position-color";
import { cn } from "@/lib/cn";
import { shiftNotes } from "./ShiftCard";

// Telefondaki vardiya: yeri ve boyu saatinden gelir (DayAgenda), içinde ad ve saat alt alta.
// Renk kuralı ShiftCard ile aynı: dolu = kişi atanmış, çerçeveli beyaz = açık vardiya.
// Ad boşluktan bölünür, saat bölünmez; kısa vardiya en az yazısı kadar yer tutar.
export default function ShiftBlock({ shift, title, position, issues, strict = false, cover, mine = false }: {
  shift: Pick<ShiftDto, "userFullName" | "positionColor" | "startTime" | "endTime" | "status">;
  title: string;
  position?: string;
  issues?: string[];
  strict?: boolean;
  cover?: OpenCoverDto;
  /** Bakan kişinin kendi vardiyası: çevresine koyu çizgi gelir. */
  mine?: boolean;
}) {
  const tone = positionTone(shift.positionColor);
  const notes = shiftNotes(shift, cover, position);
  const IssueIcon = strict ? TriangleAlert : Info;
  return (
    <span
      style={{ "--tone": tone } as CSSProperties}
      className={cn(
        cardFont,
        "block rounded-[10px] px-2.5 py-[7px] text-left tracking-[-0.012em]",
        !shift.userFullName
          ? "bg-surface text-tone-ink inset-ring-[1.5px] inset-ring-(--tone)"
          : isLightTone(tone) ? "bg-(--tone) text-ink" : "bg-tone-solid text-white",
        mine && "outline-2 outline-offset-2 outline-ink",
      )}
    >
      <span className="flex items-start justify-between gap-1.5">
        <span className="break-words text-sm font-semibold leading-[18px]">{title}</span>
        {issues && <IssueIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />}
      </span>
      <span className="block whitespace-nowrap text-[13px] leading-[17px] tabular-nums">
        {formatTime(shift.startTime)}–{formatTime(shift.endTime)}
      </span>
      {notes && <span className="block text-xs leading-4">{notes}</span>}
    </span>
  );
}
