import { cn } from "@/lib/cn";
import { SETUP_STEPS, setupCount } from "@/lib/attention";
import type { AdminTenantDto } from "@/lib/types";

/** Beş kurulum adımı: dolu parça = yapıldı. */
export function SetupMeter({ tenant, className }: { tenant: AdminTenantDto; className?: string }) {
  const missing = SETUP_STEPS.filter((s) => !tenant.setup[s.key]).map((s) => s.missing);
  return (
    <span className={cn("inline-flex items-center gap-2", className)} title={missing.length > 0 ? `Eksik: ${missing.join(", ")}` : "Kurulum tamam"}>
      <span aria-hidden="true" className="flex gap-0.5">
        {SETUP_STEPS.map((s) => (
          <span key={s.key} className={cn("h-1.5 w-3 rounded-full", tenant.setup[s.key] ? "bg-success" : "bg-line-strong")} />
        ))}
      </span>
      <span className="text-xs tabular-nums text-muted">
        <span className="sr-only">Kurulum </span>
        {setupCount(tenant)}/{SETUP_STEPS.length}
      </span>
    </span>
  );
}
