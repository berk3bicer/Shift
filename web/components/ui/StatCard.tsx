import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Özet sayı kutucuğu (Ana Sayfa üst şeridi, rapor özetleri).
// `attention` → etiketin yanında amber nokta (ör. bekleyen talep > 0).
export function StatCard({
  label,
  value,
  hint,
  icon,
  href,
  attention = false,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  href?: string;
  attention?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
          {attention && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />}
          {label}
        </p>
        {icon && <span className="text-faint [&_svg]:size-4">{icon}</span>}
      </div>
      <p className="mt-2 text-[26px] font-semibold leading-8 tracking-tight text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-1 truncate text-xs text-muted">{hint}</p>}
    </>
  );

  const box = cn(
    "block rounded-xl border border-line bg-surface p-4 shadow-card",
    // Bağlantılı kart imlece yanıt verir: 2px kalkar, gölge derinleşir (yalnız hover cihazında anlamlı).
    href &&
      "transition-[border-color,box-shadow,translate] duration-200 ease-[var(--ease-out)] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-float motion-reduce:hover:translate-y-0",
    className,
  );

  return href ? (
    <Link href={href} className={box}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
