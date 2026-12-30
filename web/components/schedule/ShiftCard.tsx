import type { CSSProperties } from "react";
import { Info, TriangleAlert } from "lucide-react";
import type { OpenCoverDto, ShiftDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import { cardFont } from "@/lib/card-font";
import { formatTime } from "@/lib/date";
import { isLightTone, positionTone } from "@/lib/position-color";
import { cn } from "@/lib/cn";

/** Saatin altına yalnız sıra dışı durum yazılır: başka görev, havuzda, yerine kişi aranıyor. */
export function shiftNotes(shift: Pick<ShiftDto, "status">, cover?: OpenCoverDto, position?: string): string {
  const text = [
    position,
    shift.status === ShiftStatus.UpForGrabs && "havuzda",
    cover && (cover.waiting > 0 ? `${cover.waiting} kişiye soruldu` : "kimse gelemiyor"),
  ].filter(Boolean).join(", ");
  return text.charAt(0).toLocaleUpperCase("tr") + text.slice(1);
}

/** Dolu = kişi atanmış, çerçeveli beyaz = açık vardiya. Taslaklar öne çıkarılınca (faded) gerisi açık tona iner ama okunur. */
export function cardFace(tone: string, open: boolean, faded: boolean): string {
  if (open) return cn("bg-surface text-tone-ink inset-ring-(--tone)", faded ? "inset-ring-1 inset-ring-(--tone)/35" : "inset-ring-[1.5px]");
  if (faded) return "bg-tone-soft text-tone-ink";
  return isLightTone(tone) ? "bg-(--tone) text-ink" : "bg-tone-solid text-white";
}

// Vardiya kartı: tamamı pozisyonun renginde, görev okunmadan sayılabilsin.
// Dolu = kişi atanmış, çerçeveli beyaz = açık vardiya. Kişi satırında isim zaten yazdığı için kart
// yalnız saati taşır; satırı olmayan yerde (açık vardiyalar, telefon) title verilir.
// Saat ve başlık hiçbir genişlikte kısaltılmaz, sığmayan alt satıra iner. Düğme içinde de
// geçerli olsun diye yalnız span kullanır.
export default function ShiftCard({
  shift,
  title,
  position,
  issues,
  strict = false,
  cover,
  dense = false,
  faded = false,
}: {
  shift: Pick<ShiftDto, "userFullName" | "positionColor" | "startTime" | "endTime" | "status">;
  title?: string;
  /** Kişi kendi görevinden başka bir işteyse o görevin adı. */
  position?: string;
  issues?: string[];
  strict?: boolean;
  cover?: OpenCoverDto; // yerine kişi aranıyor
  /** Personelin telefonda yan çevirdiği tablo: basılmaz, dar sütunda saat ortalanır, gerekirse tireden bölünür. */
  dense?: boolean;
  faded?: boolean;
}) {
  const tone = positionTone(shift.positionColor);
  const notes = shiftNotes(shift, cover, position);
  const IssueIcon = strict ? TriangleAlert : Info;
  const face = cardFace(tone, !shift.userFullName, faded);

  if (dense) {
    return (
      <span className={cn("@container block", cardFont)} style={{ "--tone": tone } as CSSProperties}>
        <span className={cn("block rounded-md px-0.5 py-[5px] text-center text-[13px] font-semibold leading-4 tracking-[-0.012em] tabular-nums @max-[5.625rem]:text-xs", face)}>
          {title && <span className="block wrap-anywhere">{title}</span>}
          {formatTime(shift.startTime)}–<wbr />{formatTime(shift.endTime)}
          {notes && <span className="block px-1 text-[11px] font-medium leading-[13px] wrap-anywhere">{notes}</span>}
        </span>
      </span>
    );
  }

  return (
    <span className={cn("@container block text-left", cardFont)} style={{ "--tone": tone } as CSSProperties}>
      <span
        className={cn(
          "flex flex-wrap items-baseline gap-x-2 rounded-md px-2 py-[7px] touch:min-h-10 touch:content-center text-[13px] leading-4 tracking-[-0.012em] tabular-nums transition-shadow duration-150 hover:shadow-raised",
          "@min-[15rem]:px-3 @min-[15rem]:py-2.5 @min-[15rem]:text-[15px] @min-[15rem]:leading-5",
          face,
        )}
      >
        {title && <span className="w-full font-semibold wrap-anywhere @min-[15rem]:w-auto @min-[15rem]:flex-1">{title}</span>}
        <span className={cn("whitespace-nowrap", !title && "font-semibold")}>
          {formatTime(shift.startTime)}–{formatTime(shift.endTime)}
        </span>
        {/* Dar kartta uyarı simgesi saatin yanına sığmaz, alt satırda notun yanına geçer. */}
        {issues && <IssueIcon aria-hidden="true" className="order-1 ml-auto size-3.5 shrink-0 self-center @min-[7.375rem]:order-none @min-[15rem]:size-4" />}
        {notes && <span className="min-w-[60%] flex-1 text-xs leading-[15px] @min-[7.375rem]:basis-full @min-[15rem]:text-[13px] @min-[15rem]:leading-[18px]">{notes}</span>}
      </span>
    </span>
  );
}
