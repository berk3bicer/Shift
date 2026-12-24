import type { ReactNode, Ref } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";

// Satır içi geri bildirim bandı (işlem sonucu, form hatası, uyarı).
// danger → role="alert" (ekran okuyucu hemen okur), diğerleri role="status".
export type AlertTone = "info" | "success" | "warning" | "danger";

const TONES: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: { box: "border-line bg-surface text-ink-soft shadow-card", icon: <Info className="text-info" /> },
  success: { box: "border-success/15 bg-success-soft text-success-ink", icon: <CircleCheck /> },
  warning: { box: "border-warning/20 bg-warning-soft text-warning-ink", icon: <TriangleAlert /> },
  danger: { box: "border-danger/15 bg-danger-soft text-danger-ink", icon: <CircleAlert /> },
};

export function Alert({
  tone = "info",
  title,
  children,
  onDismiss,
  className,
  ref,
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Verilirse sağda kapat butonu çıkar. */
  onDismiss?: () => void;
  className?: string;
  /** useReveal ile: sonuç gelince bant ekrana kaydırılır. */
  ref?: Ref<HTMLDivElement>;
}) {
  const t = TONES[tone];
  return (
    <div
      ref={ref}
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex scroll-mb-24 scroll-mt-20 animate-rise-in items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm", t.box, className)}
    >
      <span className="mt-px shrink-0 [&_svg]:size-4">{t.icon}</span>
      <div className="min-w-0 flex-1 leading-5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title ? "mt-0.5" : undefined)}>{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Kapat"
          className="-m-2 shrink-0 rounded-md p-2 opacity-70 transition-opacity hover:opacity-100 [&_svg]:size-4"
        >
          <X />
        </button>
      )}
    </div>
  );
}
