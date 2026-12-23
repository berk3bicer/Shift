import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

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
          <div className="mb-3 text-faint [&_svg]:size-5 [&_svg]:stroke-[1.75]">{icon}</div>
        ) : (
          <ShiftRows>{icon}</ShiftRows>
        ))}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-pretty text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Markanın vardiya blokları: üç satırlık boş çizelge, ortada sayfanın ikonu. */
function ShiftRows({ children }: { children: ReactNode }) {
  const bar = "h-3 rounded-[4px] bg-ink/[0.055]";
  return (
    <div className="relative mb-5 w-52">
      <div
        aria-hidden="true"
        className="space-y-1.5 [mask-image:linear-gradient(to_right,transparent,#000_30%,#000_70%,transparent)]"
      >
        <div className="flex gap-1.5"><span className={cn(bar, "w-14")} /><span className={cn(bar, "flex-1")} /><span className={cn(bar, "w-10")} /></div>
        <div className="flex gap-1.5"><span className={cn(bar, "w-8")} /><span className={cn(bar, "flex-1")} /><span className={cn(bar, "w-16")} /></div>
        <div className="flex gap-1.5"><span className={cn(bar, "w-16")} /><span className={cn(bar, "flex-1")} /><span className={cn(bar, "w-12")} /></div>
      </div>
      <div className="absolute left-1/2 top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl bg-surface text-ink-soft shadow-[0_0_0_4px_var(--color-surface),0_0_0_5px_var(--color-line)] [&_svg]:size-5 [&_svg]:stroke-[1.75]">
        {children}
      </div>
    </div>
  );
}
