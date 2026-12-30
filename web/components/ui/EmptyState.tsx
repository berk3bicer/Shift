import type { ReactNode } from "react";
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { positionTone } from "@/lib/position-color";

// Boş durum: işaret + kısa başlık + ne yapılacağını söyleyen cümle + (varsa) eylem.
// Kart içinde kullanılır; tek başına sayfada kullanırken `bordered` ver (kart gibi durur).
export function EmptyState({
  icon,
  title,
  description,
  action,
  bordered = false,
  compact = false,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  bordered?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "px-5 py-8" : "px-6 py-14",
        bordered && "rounded-xl border border-line bg-surface shadow-card",
        className,
      )}
    >
      {icon &&
        (compact ? (
          <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink [&_svg]:size-5 [&_svg]:stroke-[1.75]">{icon}</div>
        ) : (
          <ShiftRows>{icon}</ShiftRows>
        ))}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-pretty text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// Çizelgenin görev renkleri: kiremit, mavi, zeytin, hardal.
const TONES = ["#955251", "#0f4c81", "#757331", "#d69c2f"].map(positionTone);
const ROWS = [
  [["w-14", 0], ["flex-1", 1], ["w-10", 3]],
  [["w-8", 2], ["flex-1", 3], ["w-16", 0]],
  [["w-16", 1], ["flex-1", 2], ["w-12", 1]],
] as const;

/** Markanın vardiya blokları: üç satırlık boş çizelge, ortada sayfanın ikonu. */
function ShiftRows({ children }: { children: ReactNode }) {
  return (
    <div className="relative mb-6 w-64">
      <div
        aria-hidden="true"
        className="space-y-2 [mask-image:linear-gradient(to_right,transparent,#000_22%,#000_78%,transparent)]"
      >
        {ROWS.map((row, i) => (
          <div key={i} className="flex gap-2">
            {row.map(([width, tone], j) => (
              <span key={j} style={{ "--tone": TONES[tone] } as CSSProperties} className={cn("h-4 rounded-[5px] bg-tone-past", width)} />
            ))}
          </div>
        ))}
      </div>
      <div className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl bg-espresso text-on-primary shadow-[0_0_0_5px_var(--color-surface)] [&_svg]:size-[22px] [&_svg]:stroke-[1.75]">
        {children}
      </div>
    </div>
  );
}
