import type { ShiftDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import { formatTime } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import { cn } from "@/lib/cn";

// Tek vardiya kartı: solda 3px pozisyon rengi şeridi, ad, saat aralığı, pozisyon adı.
// Taslak = kesikli kenar + soluk. Pozisyon rengi (API colorCode) tek kimlik kanalı.
export default function ShiftCard({ shift }: { shift: ShiftDto }) {
  const color = positionTone(shift.positionColor);
  const isDraft = shift.status === ShiftStatus.Draft;
  const isUnassigned = !shift.userId;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border py-2 pl-3.5 pr-2.5 shadow-xs transition-colors hover:border-line-strong",
        isDraft ? "border-dashed border-line-strong opacity-70" : "border-line",
      )}
      // Kartın zemini pozisyon tonundan çok hafif bir iz taşır.
      style={{ backgroundColor: `color-mix(in oklab, ${color} 7%, var(--color-surface))` }}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} />
      <span
        className={cn(
          "block truncate text-[13px] font-medium leading-tight",
          isUnassigned ? "text-faint" : "text-ink",
        )}
      >
        {shift.userFullName ?? "Açık vardiya"}
      </span>
      <span className="mt-0.5 block text-xs tabular-nums text-muted">
        {formatTime(shift.startTime)}–{formatTime(shift.endTime)}
      </span>
      <span className="block truncate text-xs text-faint">{shift.positionName}</span>
      {shift.status === ShiftStatus.UpForGrabs && (
        <span className="block truncate text-xs font-medium text-warning-ink">Havuzda</span>
      )}
    </div>
  );
}
