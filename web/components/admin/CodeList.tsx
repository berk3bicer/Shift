"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, SearchX, Ticket } from "lucide-react";
import { Alert, Avatar, Badge, Button, Card, EmptyState, Input, PageHeader, SegmentedControl } from "@/components/ui";
import { markCodesSeen } from "@/lib/admin";
import { cardCodeText, matchesCardCode } from "@/lib/card-code";
import { formatInstant } from "@/lib/date";
import { useAdmin } from "./AdminShell";

type Tab = "used" | "unused";

// Basılı kartların kodları: hangisini kim kullandı, hangileri duruyor.
export function CodeList() {
  const { codes, openTenant } = useAdmin();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("used");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null); // kod kimliği ya da "all"
  const [error, setError] = useState<string | null>(null);

  const used = codes.filter((c) => c.usedAt);
  const unused = codes.filter((c) => !c.usedAt);
  const unseen = used.filter((c) => !c.seenAt);
  const shown = (tab === "used" ? used : unused).filter((c) => matchesCardCode(query, c.code, c.tenantName));

  async function seen(busy: string, ids: string[]) {
    setBusyId(busy);
    setError(null);
    try {
      await markCodesSeen(ids);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "İşlem tamamlanamadı.");
    } finally {
      setBusyId(null);
    }
  }

  const header = (
    <PageHeader
      title="Kart kodları"
      description={codes.length > 0 && `${codes.length} koddan ${used.length} tanesi kullanıldı, ${unused.length} tanesi duruyor.`}
      actions={
        unseen.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            leftIcon={<Check />}
            loading={busyId === "all"}
            disabled={busyId !== null}
            // Sunucu tek seferde en çok 500 kimlik alır.
            onClick={() => seen("all", unseen.slice(0, 500).map((c) => c.id))}
          >
            Hepsini gördüm
          </Button>
        )
      }
    />
  );

  if (codes.length === 0) {
    return (
      <>
        {header}
        <EmptyState bordered icon={<Ticket />} title="Henüz kod yüklenmedi" />
      </>
    );
  }

  return (
    <>
      {header}
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="İşletme adı ya da kod ara"
          placeholder="İşletme adı ya da kod ara"
          className="sm:w-72!"
        />
        <SegmentedControl<Tab>
          label="Kod durumu"
          value={tab}
          onChange={setTab}
          options={[
            { value: "used", label: "Kullanılan", count: used.length },
            { value: "unused", label: "Duran", count: unused.length },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        query.trim() ? (
          <EmptyState bordered icon={<SearchX />} title="Sonuç yok" description="Başka bir ad ya da kodla ara." />
        ) : (
          <EmptyState bordered icon={<Ticket />} title={tab === "used" ? "Henüz kullanılan kod yok" : "Duran kod kalmadı"} />
        )
      ) : tab === "used" ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {shown.map((c) => {
              const id = c.tenantId;
              const name = c.tenantName ?? "Silinmiş işletme";
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
                  <Avatar name={c.tenantName} />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span className="min-w-0 break-words">{name}</span>
                      {!c.seenAt && <Badge tone="accent">Yeni</Badge>}
                    </p>
                    <p className="mt-0.5 text-[13px] tabular-nums text-muted">
                      {cardCodeText(c.code)} kodunu kullandı, {c.days} gün eklendi
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted">{formatInstant(c.usedAt!)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {id && (
                      <Button type="button" variant="ghost" size="sm" aria-label={`${name}: işletmeyi aç`} onClick={() => openTenant(id)}>
                        İşletmeyi aç
                      </Button>
                    )}
                    {!c.seenAt && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-label={`${name}: gördüm`}
                        loading={busyId === c.id}
                        disabled={busyId !== null}
                        onClick={() => seen(c.id, [c.id])}
                      >
                        Gördüm
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-6">
          {shown.map((c) => (
            <li key={c.id} className="rounded-lg border border-line bg-surface px-3 py-2">
              <p className="text-sm font-medium tabular-nums text-ink">{cardCodeText(c.code)}</p>
              <p className="text-xs text-muted">{c.days} gün</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
