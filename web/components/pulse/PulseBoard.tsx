"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, HeartHandshake, Smile } from "lucide-react";
import { addDaysIso, formatDayLong, formatDayRange, formatDayShort, formatInstantDate, thisMondayIso, todayIso, weekDays } from "@/lib/date";
import { PULSE_LABEL, formatScore, nearestScore, overdueThanks, reasonText } from "@/lib/pulse";
import type { BranchDto, PulseWeekDto } from "@/lib/types";
import { Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, IconButton, PageHeader, StatCard } from "@/components/ui";
import Face from "./Face";
import ThanksModal from "./ThanksModal";

const OVERDUE_SHOWN = 5;

// Haftanın nabzı: solda günler ve cevaplar, sağda konuşulacak kişiler ve teşekkürler.
export default function PulseBoard({ week, branch, isOwner }: { week: PulseWeekDto; branch: BranchDto; isOwner: boolean }) {
  const router = useRouter();
  const [thank, setThank] = useState<{ userId: string; workDate?: string } | "pick" | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const today = todayIso();
  const isThisWeek = week.weekStart === thisMondayIso();
  const goTo = (monday: string) => router.push(monday === thisMondayIso() ? "/pulse" : `/pulse?week=${monday}`);

  const byDate = new Map(week.days.map((d) => [d.date, d]));
  const low = week.days.filter((d) => d.reason);
  const overdue = isThisWeek ? overdueThanks(week.team, today) : [];
  const canThank = new Set(week.team.map((m) => m.userId));

  return (
    <div>
      {thank && (
        <ThanksModal
          branchId={branch.id}
          team={week.team}
          to={thank === "pick" ? null : thank}
          onClose={() => setThank(null)}
          onSent={(name) => {
            setThank(null);
            setSent(name);
            router.refresh();
          }}
        />
      )}
      <PageHeader
        title="Nabız ve Takdir"
        description="Vardiyalar nasıl geçti, kimin emeğine teşekkür edildi."
        actions={
          <Button type="button" leftIcon={<HeartHandshake />} disabled={week.team.length === 0} onClick={() => setThank("pick")}>
            Teşekkür et
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <IconButton type="button" variant="secondary" label="Önceki hafta" onClick={() => goTo(addDaysIso(week.weekStart, -7))}>
            <ChevronLeft />
          </IconButton>
          <span className="min-w-28 text-center text-sm font-medium tabular-nums text-ink">
            {formatDayRange(week.weekStart, addDaysIso(week.weekStart, 6))}
          </span>
          <IconButton type="button" variant="secondary" label="Sonraki hafta" disabled={isThisWeek} onClick={() => goTo(addDaysIso(week.weekStart, 7))}>
            <ChevronRight />
          </IconButton>
          {!isThisWeek && <Button type="button" variant="secondary" size="sm" onClick={() => goTo(thisMondayIso())}>Bu hafta</Button>}
        </div>
      </PageHeader>

      <div className="space-y-6">
        {sent !== null && <Alert tone="success" onDismiss={() => setSent(null)}>Teşekkürün {sent} için gönderildi.</Alert>}
        {!week.enabled && (
          <Alert tone="info">
            Vardiya sonu sorusu kapalı, yeni cevap gelmez.{" "}
            {isOwner ? <Link href="/settings" className="font-medium underline underline-offset-2">Ayarlardan aç</Link> : "İşletme sahibi Ayarlar'dan açabilir."}
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <StatCard
            className="col-span-2 sm:col-span-1"
            label="Haftanın nabzı"
            value={week.average === null ? "Yok" : `${formatScore(week.average)} / 5`}
            hint={week.previousAverage === null ? "Önceki haftadan cevap yok" : `Önceki hafta ${formatScore(week.previousAverage)}`}
            icon={<Smile />}
          />
          <StatCard label="Cevap" value={week.answers.length} hint={`${week.shiftCount} biten vardiyadan`} />
          <StatCard label="Teşekkür" value={week.thanks.length} hint="Bu şubeden gönderilen" icon={<HeartHandshake />} />
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Card className="overflow-hidden">
            <CardHeader divider title="Günler ve cevaplar" />
            {week.answers.length === 0 ? (
              <EmptyState
                compact
                icon={<Smile />}
                title={isThisWeek ? "Bu hafta henüz cevap yok" : "O hafta cevap verilmemiş"}
                description="Ekip çıkış yaptığında telefonunda tek soru görür. Cevap vermek isteğe bağlı."
              />
            ) : (
              <>
                <ol className="grid grid-cols-7 border-b border-line">
                  {weekDays(week.weekStart).map((d) => {
                    const day = byDate.get(d.iso);
                    return (
                      <li key={d.iso} className="flex flex-col items-center gap-1.5 border-l border-line px-1 py-3 first:border-l-0">
                        <span className="text-xs text-muted">{d.name}</span>
                        {day ? (
                          <>
                            <Face score={nearestScore(day.average)} className="size-6" />
                            <span className="text-xs font-medium tabular-nums text-ink">{formatScore(day.average)}</span>
                            <span className="sr-only">, {day.count} cevap</span>
                          </>
                        ) : (
                          <span className="flex h-11 items-center text-xs text-faint" aria-label="Cevap yok">Yok</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {low.length > 0 && (
                  <ul className="space-y-1.5 border-b border-line bg-subtle px-5 py-3.5 text-sm">
                    {low.map((d) => (
                      <li key={d.date} className="text-ink-soft">
                        <span className="font-medium text-ink">{formatDayLong(d.date)}:</span> {reasonText(d.reason!)}
                      </li>
                    ))}
                  </ul>
                )}
                <ul className="divide-y divide-line">
                  {week.answers.map((a) => (
                    <li key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                      <Face score={a.score} className="mt-0.5 size-6" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                          <span className="font-medium text-ink">{a.name}</span>
                          <span className="text-muted">{PULSE_LABEL[a.score]}, {formatDayShort(a.workDate)}</span>
                          {a.ownerOnly && <Badge>Yalnız sana</Badge>}
                        </p>
                        {a.comment && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-soft">{a.comment}</p>}
                      </div>
                      {canThank.has(a.userId) && (
                        <IconButton type="button" label={`${a.name} için teşekkür et`} onClick={() => setThank({ userId: a.userId, workDate: a.workDate })}>
                          <HeartHandshake />
                        </IconButton>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <div className="space-y-6">
            {isThisWeek && week.watch.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader divider title="Sohbet iyi gelebilir" description="Son üç cevabının üçü de zor" />
                <ul className="divide-y divide-line">
                  {week.watch.map((p) => (
                    <li key={p.userId} className="flex items-center gap-3 px-5 py-3.5">
                      <Avatar name={p.name} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{p.name}</span>
                      <span className="flex gap-1">
                        {p.scores.map((s, i) => <Face key={i} score={s} />)}
                        <span className="sr-only">{p.scores.map((s) => PULSE_LABEL[s]).join(", ")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {overdue.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader divider title="Bir süredir teşekkür almayanlar" description="Bu hafta çalıştılar" />
                <ul className="divide-y divide-line">
                  {overdue.slice(0, OVERDUE_SHOWN).map((m) => (
                    <li key={m.userId} className="flex items-center gap-3 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{m.name}</p>
                        <p className="text-xs text-muted">
                          {m.shiftCount} vardiya, {m.lastThankedAt ? `son teşekkür ${formatInstantDate(m.lastThankedAt)}` : "henüz teşekkür almadı"}
                        </p>
                      </div>
                      <Button type="button" size="sm" variant="secondary" aria-label={`${m.name} için teşekkür et`} onClick={() => setThank({ userId: m.userId })}>
                        Teşekkür et
                      </Button>
                    </li>
                  ))}
                </ul>
                {overdue.length > OVERDUE_SHOWN && (
                  <p className="border-t border-line px-5 py-3 text-xs text-muted">{overdue.length - OVERDUE_SHOWN} kişi daha var</p>
                )}
              </Card>
            )}

            <Card className="overflow-hidden">
              <CardHeader divider title="Gönderilen teşekkürler" />
              {week.thanks.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">{isThisWeek ? "Bu hafta henüz teşekkür yok." : "O hafta teşekkür gönderilmemiş."}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {week.thanks.map((t) => (
                    <li key={t.id} className="px-5 py-3.5">
                      <p className="text-sm font-medium text-ink">{t.toName}</p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-soft">{t.message}</p>
                      <p className="mt-1 text-xs text-muted">{t.fromName}, {formatDayShort(t.workDate)} vardiyası için</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
