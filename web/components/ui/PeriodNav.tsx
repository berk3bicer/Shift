import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Dönem gezgini: önceki ok, dönem adı ve sonraki ok tek kutuda. Okları ghost IconButton /
 *  ButtonLink olarak, dönem adını PeriodLabel olarak ver. */
export function PeriodNav({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-center rounded-lg bg-surface shadow-[inset_0_0_0_1px_var(--color-line-strong),var(--shadow-xs)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PeriodLabel({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("min-w-28 px-1 text-center text-sm font-medium tabular-nums text-ink", className)}>{children}</span>;
}
