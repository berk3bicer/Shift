import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Özet sayıların şeridi: tek kart, hücreler ince çizgiyle ayrılır. Sütun sayısını className verir
 *  (ör. "grid-cols-2 lg:grid-cols-4"). Son satır boşluk bırakmasın, gerekirse hücreye col-span ver. */
export function StatGroup({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("grid gap-px overflow-hidden rounded-xl border border-line bg-line shadow-card", className)}>
      {children}
    </div>
  );
}

// Şeridin bir hücresi. `attention` → etiketin yanında amber nokta (ör. bekleyen talep > 0).
export function StatCard({
  label,
  value,
  hint,
  href,
  attention = false,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  attention?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-[13px] text-muted">
        {attention && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />}
        {label}
        {href && (
          <ChevronRight
            aria-hidden="true"
            className="ml-auto size-3.5 text-faint transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        )}
      </p>
      <p className="mt-1.5 text-2xl font-semibold leading-8 tracking-tight max-[359px]:text-xl max-[359px]:leading-8 text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
    </>
  );

  const box = cn("block bg-surface px-5 py-4 max-[359px]:px-4", className);

  return href ? (
    <Link href={href} className={cn("group transition-colors hover:bg-[color-mix(in_oklab,var(--color-subtle)_50%,var(--color-surface))] focus-visible:-outline-offset-2!", box)}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
