import { SubscriptionState, type AdminTenantDto } from "./types";

// Deneme takibi: işletmeler kalan güne göre sütunlara ayrılır.

export type DaysTone = "danger" | "warning" | "neutral";
export const daysTone = (daysLeft: number): DaysTone => (daysLeft <= 3 ? "danger" : daysLeft <= 7 ? "warning" : "neutral");

const byEnd = (a: AdminTenantDto, b: AdminTenantDto) => a.status.endsAt.localeCompare(b.status.endsAt);

/** Denemesi süren işletmeler, önce biten üstte. */
export const runningTrials = (tenants: AdminTenantDto[]) => tenants.filter((t) => t.status.state === SubscriptionState.Trial).sort(byEnd);

export const endingSoon = (tenants: AdminTenantDto[], days = 7) => runningTrials(tenants).filter((t) => t.status.daysLeft <= days);

export function trialColumns(tenants: AdminTenantDto[]) {
  const trials = runningTrials(tenants);
  const between = (min: number, max: number) => trials.filter((t) => t.status.daysLeft >= min && t.status.daysLeft <= max);
  return [
    { key: "week", title: "Bu hafta bitiyor", hint: "7 gün ya da daha az", tone: "danger", tenants: between(0, 7) },
    { key: "next", title: "Sırada", hint: "8–14 gün", tone: "warning", tenants: between(8, 14) },
    { key: "later", title: "Zamanı var", hint: "15 gün ve üzeri", tone: "success", tenants: between(15, Infinity) },
    // En yeni biten üstte: geri kazanma şansı en yüksek olan.
    {
      key: "ended",
      title: "Süresi bitti",
      hint: "Panel salt okunur",
      tone: "neutral",
      tenants: tenants.filter((t) => t.status.state === SubscriptionState.ReadOnly).sort((a, b) => byEnd(b, a)),
    },
  ] as const;
}
