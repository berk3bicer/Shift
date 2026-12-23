"use client";

import { useState } from "react";
import { ArrowRight, CircleCheck, Hourglass, MessageSquare } from "lucide-react";
import { Avatar, Badge, Button, ButtonLink, Card, CardHeader, EmptyState, StatCard, StatGroup } from "@/components/ui";
import { FEEDBACK_KIND, SETUP_STEPS, attentionText, needsAttention } from "@/lib/attention";
import { cn } from "@/lib/cn";
import { formatInstant, formatInstantDate } from "@/lib/date";
import { daysTone, endingSoon, runningTrials, type DaysTone } from "@/lib/trials";
import { SubscriptionState as S } from "@/lib/types";
import { useAdmin } from "./AdminShell";
import { PhoneLinks } from "./PhoneLinks";

const SHOWN = 5;

const TILE: Record<DaysTone, string> = {
  danger: "bg-danger-soft text-danger-ink",
  warning: "bg-warning-soft text-warning-ink",
  neutral: "bg-subtle text-ink-soft",
};

export function Overview({ greeting, today }: { greeting: string; today: string }) {
  const { tenants } = useAdmin();
  const week = endingSoon(tenants).length;
  const waiting = needsAttention(tenants).length;
  const paying = tenants.filter((t) => t.status.state === S.Active || t.status.state === S.Grace).length;
  const late = tenants.filter((t) => t.status.state === S.Grace).length;
  const closed = tenants.filter((t) => !t.status.canWrite).length;

  return (
    <>
      <header className="mb-6 sm:mb-8">
        <p className="text-[13px] text-muted">{today}</p>
        <h1 className="mt-1 text-display text-ink">{greeting}</h1>
        <p className="mt-1 text-sm text-muted">
          {waiting > 0 ? `${waiting} işletme ilgi bekliyor` : "Bekleyen işletme yok"}
          {week > 0 ? `, ${week} denemenin süresi bu hafta bitiyor.` : ", bu hafta biten deneme yok."}
        </p>
      </header>

      <StatGroup className="grid-cols-2 xl:grid-cols-4">
        <StatCard label="Denemede" value={runningTrials(tenants).length} hint="Süresi devam eden" href="/yonetim/denemeler" />
        <StatCard label="Bu hafta bitiyor" value={week} hint="Son 7 günü" href="/yonetim/denemeler" attention={week > 0} />
        <StatCard label="Ödeyen" value={paying} hint={late > 0 ? `${late} ödeme gecikti` : "Geciken ödeme yok"} href="/yonetim/isletmeler" attention={late > 0} />
        <StatCard label="Kapalı" value={closed} hint="Bitti ya da askıda" href="/yonetim/isletmeler" />
      </StatGroup>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <AttentionCard />
          <SetupFunnel />
        </div>
        <div className="space-y-6">
          <EndingCard />
          <LatestMessages />
        </div>
      </div>
    </>
  );
}

function AttentionCard() {
  const { tenants, openTenant } = useAdmin();
  const [showAll, setShowAll] = useState(false);
  const waiting = needsAttention(tenants);
  return (
    <Card className="overflow-hidden">
      <CardHeader divider title="İlgi isteyenler" description="Görüşme notu yazdığın işletme bu listeden iner." />
      {waiting.length === 0 ? (
        <EmptyState compact icon={<CircleCheck />} title="Herkesle ilgilendin" description="Yeni bir durum olunca burada görünür." />
      ) : (
        <ul className="divide-y divide-line">
          {waiting.slice(0, showAll ? undefined : SHOWN).map((t) => (
            <li key={t.id} className="flex gap-3 px-5 py-3 max-sm:flex-col sm:items-center">
              <Avatar name={t.name} className="max-sm:hidden" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{t.name}</p>
                <p className="mt-0.5 break-words text-[13px] text-muted">{attentionText(t)}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {t.ownerPhone && <PhoneLinks compact phone={t.ownerPhone} name={t.name} />}
                <Button type="button" variant="secondary" size="sm" aria-label={`${t.name}: not yaz`} onClick={() => openTenant(t.id)}>
                  Not yaz
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {waiting.length > SHOWN && (
        <div className="border-t border-line px-3 py-2">
          <Button type="button" variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Daha az göster" : `Tümünü göster (${waiting.length})`}
          </Button>
        </div>
      )}
    </Card>
  );
}

function EndingCard() {
  const { tenants, openTenant } = useAdmin();
  const ending = endingSoon(tenants, 14).slice(0, SHOWN);
  return (
    <Card className="overflow-hidden">
      <CardHeader
        divider
        title="Bitmeye yakın denemeler"
        description="Önümüzdeki 14 gün"
        actions={
          <ButtonLink href="/yonetim/denemeler" variant="ghost" size="sm" rightIcon={<ArrowRight />}>
            Tümü
          </ButtonLink>
        }
      />
      {ending.length === 0 ? (
        <EmptyState compact icon={<Hourglass />} title="Yakında biten yok" description="14 günden az kalan denemeler burada görünür." />
      ) : (
        <ul className="divide-y divide-line">
          {ending.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => openTenant(t.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-subtle/50">
                <span className={cn("flex size-11 shrink-0 flex-col items-center justify-center rounded-lg", TILE[daysTone(t.status.daysLeft)])}>
                  <span className="text-[17px] font-semibold leading-5 tabular-nums">{t.status.daysLeft}</span>
                  <span className="text-[11px] leading-3">gün</span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{t.name}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{formatInstantDate(t.status.endsAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LatestMessages() {
  const { messages } = useAdmin();
  return (
    <Card className="overflow-hidden">
      <CardHeader
        divider
        title="Gelen mesajlar"
        actions={
          messages.length > 0 && (
            <ButtonLink href="/yonetim/mesajlar" variant="ghost" size="sm" rightIcon={<ArrowRight />}>
              Tümü
            </ButtonLink>
          )
        }
      />
      {messages.length === 0 ? (
        <EmptyState compact icon={<MessageSquare />} title="Yeni mesaj yok" description="İşletme sahipleri Bize yaz sayfasından yazınca burada görünür." />
      ) : (
        <ul className="divide-y divide-line">
          {messages.slice(0, 3).map((m) => (
            <li key={m.id} className="px-5 py-3">
              <div className="flex items-center gap-2">
                <Badge tone={FEEDBACK_KIND[m.kind].tone}>{FEEDBACK_KIND[m.kind].label}</Badge>
                <span className="min-w-0 truncate text-[13px] font-medium text-ink">{m.tenantName}</span>
                <span className="ml-auto shrink-0 text-xs text-muted">{formatInstant(m.createdAt)}</span>
              </div>
              <p className="mt-1.5 line-clamp-2 break-words text-[13px] text-ink-soft">{m.text}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Kaç işletme hangi adıma geldi: en çok nerede takılıyorlar?
function SetupFunnel() {
  const { tenants } = useAdmin();
  if (tenants.length === 0) return null;
  return (
    <Card>
      <CardHeader divider title="Kurulumda nereye geldiler" description={`${tenants.length} işletmeden kaçı adımı tamamladı`} />
      <ul className="space-y-3.5 px-5 py-4">
        {SETUP_STEPS.map((s) => {
          const done = tenants.filter((t) => t.setup[s.key]).length;
          return (
            <li key={s.key} className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-3 text-[13px]">
              <span className="text-ink-soft">{s.label}</span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-subtle">
                <span className="block h-full rounded-full bg-coffee" style={{ width: `${(done / tenants.length) * 100}%` }} />
              </span>
              <span className="text-right font-medium tabular-nums text-ink">{done}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
