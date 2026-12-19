import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Boş durum: ikon + kısa başlık + ne yapılacağını söyleyen cümle + (varsa) eylem.
// Kart içinde kullanılır; tek başına sayfada kullanırken `bordered` ver (kesikli çerçeve).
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
        compact ? "px-4 py-8" : "px-6 py-14",
        bordered && "rounded-xl border border-dashed border-line-strong bg-surface/60",
        className,
      )}
    >
      {icon && (
        <div className="mb-4 flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-muted shadow-xs [&_svg]:size-5">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
