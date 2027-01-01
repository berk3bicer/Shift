import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export const TAB_BAR =
  "tab-bar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]";
export const TAB_ITEM =
  "flex h-16 w-full flex-col items-center justify-center gap-1 transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100";

/** Alt çubuktaki bir yer: simge ve adı. Açık olan yerin simgesi dolu zeminde durur. */
export function TabFace({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
  return (
    <>
      <span
        className={cn(
          "flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-150",
          active ? "bg-primary text-on-primary" : "text-muted",
        )}
      >
        <Icon aria-hidden="true" strokeWidth={active ? 2 : 1.8} className="size-5" />
      </span>
      <span className={cn("text-[11px] leading-4", active ? "font-semibold text-ink" : "font-medium text-muted")}>{label}</span>
    </>
  );
}
