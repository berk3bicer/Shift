import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

// Kart: beyaz yüzey + hairline + neredeyse düz gölge. Köşe her zaman rounded-xl (12px).
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-card=""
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
        // Dar ekranda uzun açıklama eyleme sıkışmaz, eylem alta iner.
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-5 sm:flex-nowrap",
        // Eylemli ve eylemsiz başlıklar aynı yükseklikte.
        divider ? "min-h-[3.25rem] border-b border-line py-3" : "pb-1 pt-4",
        className,
      )}
    >
      <div className={cn("flex min-w-0 flex-1 gap-3", icon ? "basis-52" : "basis-40", description ? "items-start" : "items-center")}>
        {icon && <span className="flex h-[1.375rem] shrink-0 items-center text-muted [&_svg]:size-[18px]">{icon}</span>}
        <div className="min-w-0">
          <h2 className="text-heading text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="-my-1 flex shrink-0 items-center gap-2">{actions}</div>}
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
