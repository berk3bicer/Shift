import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Dokunulan bir yerin simgesi: beyaz, hafif kabarık kare. Bağlantının `group` olması basınca küçülmesini sağlar. */
export function IconTile({ children, active = false, className }: { children: ReactNode; active?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-xl transition-[scale] duration-150 group-active:scale-95 motion-reduce:group-active:scale-100 [&_svg]:size-[21px] [&_svg]:stroke-[1.75]",
        active ? "bg-primary text-on-primary" : "bg-surface text-ink-soft shadow-card ring-1 ring-ink/[0.06]",
        className,
      )}
    >
      {children}
    </span>
  );
}
