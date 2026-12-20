import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

// Kart: beyaz yüzey + hairline + neredeyse düz gölge. Köşe her zaman rounded-xl (12px).
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-xl border border-line bg-surface shadow-card", className)}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  icon,
  actions,
  divider = false,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Küçük ikon (lucide öğesi, ör. <Users />) — nötr kutuda gösterilir. */
  icon?: ReactNode;
  actions?: ReactNode;
  /** Başlığın altına ince çizgi (liste/tablo kartlarında). */
  divider?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 px-5 pt-4",
        divider ? "border-b border-line pb-3.5" : "pb-1",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-muted [&_svg]:size-4">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-heading text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

export function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex items-center justify-end gap-2 border-t border-line px-5 py-3", className)}
      {...props}
    />
  );
}
