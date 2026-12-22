"use client";

import { useState } from "react";
import { Building2 } from "lucide-react";
import { Avatar, Badge, Button, Card, EmptyState, Input, PageHeader, SegmentedControl, TBody, TD, TH, THead, TR, Table } from "@/components/ui";
import { formatInstant, formatInstantDate } from "@/lib/date";
import { SUBSCRIPTION_BADGE } from "@/lib/subscription";
import { SubscriptionState as S, type AdminTenantDto } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { SetupMeter } from "./SetupMeter";

type Filter = "all" | "trial" | "active" | "closed";
const FILTERS: Record<Filter, { label: string; match: (t: AdminTenantDto) => boolean }> = {
  all: { label: "Tümü", match: () => true },
  trial: { label: "Deneme", match: (t) => t.status.state === S.Trial },
  active: { label: "Ödeyen", match: (t) => t.status.state === S.Active || t.status.state === S.Grace },
  closed: { label: "Kapalı", match: (t) => !t.status.canWrite },
};
const norm = (s: string) => s.toLocaleLowerCase("tr-TR");

export function TenantList() {
  const { tenants, openTenant } = useAdmin();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const q = norm(query.trim());
  const shown = tenants.filter(FILTERS[filter].match).filter((t) => norm(`${t.name} ${t.ownerName ?? ""} ${t.ownerEmail ?? ""}`).includes(q));

  return (
    <>
      <PageHeader title="İşletmeler" description="Bütün kayıtlar. Birini açıp not yazabilir, süre ekleyebilir ya da ödeme işleyebilirsin." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl
          label="Durum"
          value={filter}
          onChange={setFilter}
          options={(Object.keys(FILTERS) as Filter[]).map((value) => ({
            value,
            label: FILTERS[value].label,
          }))}
        />
        <Input
          type="search"
          aria-label="İşletme ara"
          placeholder="İşletme ya da sahip ara"
          className="max-sm:h-10 sm:ml-auto sm:w-64!"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={<Building2 />} title="İşletme bulunamadı" description="Filtreyi ya da aramayı değiştir." />
        ) : (
          <>
            {/* Telefonda tablo yerine liste: yana kaydırma yok. */}
            <ul className="divide-y divide-line md:hidden">
              {shown.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => openTenant(t.id)} className="flex w-full items-start gap-3 px-4 py-3.5 text-left">
                    <Avatar name={t.name} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-ink">{t.name}</span>
                        <StatusBadge tenant={t} />
                      </span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {formatInstantDate(t.status.endsAt)}
                        {t.status.canWrite && ` (${t.status.daysLeft} gün)`}
                      </span>
                      <SetupMeter tenant={t} className="mt-1.5" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="max-md:hidden">
              <Table>
                <THead>
                  <tr>
                    <TH>İşletme</TH>
                    <TH>Durum</TH>
                    <TH>Bitiş</TH>
                    <TH>Kurulum</TH>
                    <TH align="right">Şube</TH>
                    <TH align="right">Kişi</TH>
                    <TH>Son kullanım</TH>
                    <TH aria-label="İşlem" />
                  </tr>
                </THead>
                <TBody>
                  {shown.map((t) => (
                    <TR key={t.id}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={t.name} />
                          <div className="min-w-0">
                            <p className="font-medium text-ink">{t.name}</p>
                            <p className="text-xs text-muted">
                              {t.ownerEmail ?? "Sahip yok"}
                              {t.ownerEmail && !t.ownerVerified && " (doğrulanmadı)"}
                            </p>
                          </div>
                        </div>
                      </TD>
                      <TD>
                        <StatusBadge tenant={t} />
                      </TD>
                      <TD className="whitespace-nowrap">
                        {formatInstantDate(t.status.endsAt)}
                        {t.status.canWrite && <span className="block text-xs text-muted">{t.status.daysLeft} gün kaldı</span>}
                      </TD>
                      <TD>
                        <SetupMeter tenant={t} />
                      </TD>
                      <TD align="right">{t.branches}</TD>
                      <TD align="right">{t.people}</TD>
                      <TD className="whitespace-nowrap text-muted">{t.lastSeenAt ? formatInstant(t.lastSeenAt) : "Hiç"}</TD>
                      <TD align="right">
                        <Button type="button" variant="secondary" size="sm" aria-label={`${t.name}: aç`} onClick={() => openTenant(t.id)}>
                          Aç
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </>
        )}
      </Card>
    </>
  );
}

function StatusBadge({ tenant }: { tenant: AdminTenantDto }) {
  const badge = SUBSCRIPTION_BADGE[tenant.status.state];
  return <Badge tone={badge.tone}>{badge.label}</Badge>;
}
