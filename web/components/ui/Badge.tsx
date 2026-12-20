import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// Durum rozeti. Ton = anlam (renk değil):
//  neutral → pasif/taslak/bilgi yok   accent  → marka vurgusu (seçili, yeni)
//  success → onaylandı/tamam/aktif    warning → bekliyor/dikkat
//  danger  → reddedildi/acil/hata     info    → sürüyor/bilgi
// Tüm metin/zemin çiftleri AA (≥ 5.6). Durum → ton eşlemesi için lib/status.ts.
export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-subtle text-muted ring-ink/10",
  accent: "bg-accent-soft text-accent-ink ring-accent/30",
  success: "bg-success-soft text-success-ink ring-success/20",
  warning: "bg-warning-soft text-warning-ink ring-warning/25",
  danger: "bg-danger-soft text-danger-ink ring-danger/20",
  info: "bg-info-soft text-info-ink ring-info/20",
};

const DOTS: Record<BadgeTone, string> = {
  neutral: "bg-faint",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
};

export function Badge({
  tone = "neutral",
  dot = false,
  icon,
  className,
  children,
}: {
  tone?: BadgeTone;
  /** Solda küçük renk noktası (durum listelerinde). */
  dot?: boolean;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium ring-1 ring-inset [&_svg]:size-3",
        TONES[tone],
        className,
      )}
    >
      {dot && <span aria-hidden="true" className={cn("size-1.5 rounded-full", DOTS[tone])} />}
      {icon}
      {children}
    </span>
  );
}
