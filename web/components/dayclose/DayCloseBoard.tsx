"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, MoonStar } from "lucide-react";
import {
  Alert, Button, ButtonLink, Card, Checkbox, Field, PageHeader, PeriodLabel, PeriodNav, Textarea, useConfirm,
} from "@/components/ui";
import { canOpen } from "@/components/shell/nav";
import { closeDay, reopenDay } from "@/lib/api-client";
import { addDaysIso, formatDayLong, formatDayShort, formatInstantTime } from "@/lib/date";
import { atClock, DAYS_BACK, itemMeta, openItems, statusText, tomorrowLines } from "@/lib/day-close";
import type { Access } from "@/lib/roles";
import type { DayCloseDto, DayCloseHistoryDto, DayCloseItem } from "@/lib/types";

const ROWS_SHOWN = 6;

export default function DayCloseBoard({
  day,
  history,
  branchId,
  date,
  today,
  access,
}: {
  day: DayCloseDto;
  history: DayCloseHistoryDto[] | null; // null: yüklenemedi
  branchId: string;
  date: string;
  today: string; // iş günü
  access: Access;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [note, setNote] = useState("");
  const [carry, setCarry] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = useRef(false); // çift dokunuşta ikinci istek gitmesin
  const past = date !== today;
  const oldest = addDaysIso(today, -DAYS_BACK);
  const closed = day.closed;
  const closedDays = history?.filter((h) => h.closed) ?? null; // kapatılmayan günler ok ile gezilir, listeyi doldurmaz
  const hasTasks = day.items.some((i) => i.key === "tasks" && !i.ok);

  // Sonuç ne olursa olsun ekran sunucudan tazelenir.
  async function run(action: () => Promise<unknown>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem yapılamadı.");
      window.scrollTo({ top: 0 });
    } finally {
      busy.current = false;
      setSaving(false);
      startRefresh(() => router.refresh());
    }
  }

  const close = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await closeDay({ branchId, date, note: note.trim() || null, carryTasks: hasTasks && carry });
      setNote(""); // yeniden açılırsa aynı not deftere iki kez yazılmasın
    });
  };

  async function reopen(id: string) {
    const ok = await confirm({
      title: "Gün yeniden açılsın mı?",
      description: "Kapanış kaydı silinir, yeniden kapatınca güncel hâl yazılır.",
      confirmLabel: "Yeniden aç",
    });
    if (ok) await run(() => reopenDay(id));
  }

  const dayLink = (iso: string) => (iso === today ? "/gunu-kapat" : `/gunu-kapat?date=${iso}`);
  const arrow = (iso: string, label: string, enabled: boolean, icon: React.ReactNode) =>
    enabled ? (
      <ButtonLink href={dayLink(iso)} variant="ghost" iconOnly aria-label={label} title={label}>{icon}</ButtonLink>
    ) : (
      <Button type="button" variant="ghost" iconOnly aria-label={label} disabled>{icon}</Button>
    );

  return (
    <div className="mx-auto max-w-2xl">
      {confirmDialog}
      <PageHeader
        title="Günü Kapat"
        description="Günün açık işlerini gör, yarına not bırak."
        actions={
          <PeriodNav label="Gün seç">
            {arrow(addDaysIso(date, -1), "Önceki gün", date > oldest, <ChevronLeft />)}
            <PeriodLabel>{date === today ? "Bugün" : formatDayShort(date)}</PeriodLabel>
            {arrow(addDaysIso(date, 1), "Sonraki gün", past, <ChevronRight />)}
          </PeriodNav>
        }
      />

      {/* Kapanınca ve yeniden açılınca ekran okuyucu durumu söylesin. */}
      <p role="status" className="sr-only">{closed ? "Gün kapatıldı." : statusText(day.openCount, day.items, day.isToday)}</p>

      {error && <Alert tone="danger" className="mb-4" onDismiss={() => setError(null)}>{error}</Alert>}

      {closed ? (
        <Card className="animate-rise-in overflow-hidden motion-reduce:animate-none">
          <div className="px-5 py-5">
            <p className="text-xs text-muted">{formatDayLong(date)}</p>
            <h2 className="mt-1 text-title text-ink">
              {closed.byName ? `${closed.byName} ` : ""}
              <span className="tabular-nums">{atClock(formatInstantTime(closed.at))}</span> {closed.byName ? "kapattı" : "kapatıldı"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {closed.openCount === 0 ? "Açık iş kalmadı." : `${closed.openCount} iş açık kaldı.`}
              {closed.carriedCount > 0 && ` ${closed.carriedCount} görev ertesi güne taşındı.`}
            </p>
          </div>

          {openItems(closed.items).length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {openItems(closed.items).map((item) => (
                <li key={item.key} className="px-5 py-3.5">
                  <h3 className="text-sm font-medium text-ink">{itemMeta(item.key, date, past).title}</h3>
                  <Rows item={item} />
                </li>
              ))}
            </ul>
          )}

          {closed.note && (
            <div className="border-t border-line px-5 py-3.5">
              <h3 className="text-sm font-medium text-ink">Not</h3>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{closed.note}</p>
            </div>
          )}

          {closed.canReopen && (
            <div className="border-t border-line px-5 py-3">
              <Button type="button" variant="secondary" loading={saving || refreshing} onClick={() => reopen(closed.id)}>
                Yeniden aç
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <form onSubmit={close}>
          <h2 className="mb-3 text-title text-ink">{statusText(day.openCount, day.items, day.isToday)}</h2>

          {day.items.length > 0 && (
            <Card className="divide-y divide-line overflow-hidden">
              {day.items.map((item) => {
                const meta = itemMeta(item.key, date, past);
                const link = canOpen(access, meta.href);
                if (item.ok) {
                  return (
                    <div key={item.key} className="flex items-center gap-3 px-5 py-3 text-sm text-muted">
                      <Check aria-hidden="true" className="size-4 shrink-0 text-success" strokeWidth={2.25} />
                      <span className="min-w-0">
                        {meta.done}
                        {item.key === "tomorrow" && <span className="block text-[13px] tabular-nums">{tomorrowLines(item).join(" · ")}</span>}
                      </span>
                    </div>
                  );
                }
                return (
                  <section key={item.key} aria-labelledby={`dc-${item.key}`} className="px-5 py-4">
                    <div className="flex items-start gap-3">
                      <span aria-hidden="true" className="mt-1.5 flex size-4 shrink-0 justify-center">
                        <span className="size-2 rounded-full bg-warning" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <h3 id={`dc-${item.key}`} className="min-w-0 text-sm font-semibold text-ink">
                            {meta.title}
                            {item.key !== "tomorrow" && item.count > 1 && <span className="font-normal tabular-nums text-muted"> ({item.count})</span>}
                          </h3>
                          {link && (
                            <ButtonLink href={meta.href} variant="ghost" size="sm" className="-my-2.5 -mr-3 shrink-0 desk:-my-1.5">
                              {meta.action}
                            </ButtonLink>
                          )}
                        </div>
                        <Rows item={item} />
                        {item.key === "tasks" && (
                          <label className="mt-2 flex min-h-10 cursor-pointer items-center gap-3 text-sm text-ink">
                            <Checkbox checked={carry} onChange={(e) => setCarry(e.target.checked)} />
                            {past ? "Ertesi güne taşı" : "Yarına taşı"}
                          </label>
                        )}
                      </div>
                    </div>
                  </section>
                );
              })}
            </Card>
          )}

          {day.canClose && <Field label={past ? "Ertesi güne not" : "Yarına not"} htmlFor="dc-note" optional className="mt-5" hint="Vardiya defterine de devir notu olarak yazılır.">
            <Textarea id="dc-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>}

          {/* Telefonda alt çubuğun hemen üstünde durur: tek elle ulaşılır. */}
          {day.canClose && <div className="tab-bar-above sticky bottom-(--bar) z-10 -mx-1 bg-canvas px-1 py-3">
            <Button type="submit" size="lg" fullWidth leftIcon={<MoonStar />} loading={saving || refreshing}>
              Günü kapat
            </Button>
            {day.openCount > 0 && <p className="mt-1.5 text-center text-xs text-muted">Açık kalanlar kapanışa yazılır.</p>}
          </div>}
        </form>
      )}

      <section aria-labelledby="dc-history" className="mt-8">
        <h2 id="dc-history" className="mb-2 text-heading text-ink">Son kapanışlar</h2>
        {closedDays === null ? (
          <p className="text-sm text-muted">Geçmiş yüklenemedi. Sayfayı yenile.</p>
        ) : closedDays.length === 0 ? (
          <p className="text-sm text-muted">Henüz kapatılan gün yok.</p>
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {closedDays.map((h) => {
              const body = (
                <>
                  <span className="w-14 shrink-0 text-sm font-medium tabular-nums text-ink">{formatDayShort(h.date)}</span>
                  <span className="min-w-0 flex-1 break-words text-[13px] text-muted">
                    {[h.at && formatInstantTime(h.at), h.byName].filter(Boolean).join(", ")}
                  </span>
                  {!!h.openCount && <span className="shrink-0 text-[13px] tabular-nums text-warning-ink">{h.openCount} açık</span>}
                </>
              );
              const row = "flex min-h-11 items-center gap-3 px-5 py-2";
              // Yedi günden eskisi açılamaz, satır yalnız bilgi verir.
              return h.date >= oldest && h.date <= today ? (
                <Link key={h.date} href={dayLink(h.date)} aria-current={h.date === date ? "page" : undefined} className={`${row} transition-colors hover:bg-subtle aria-[current=page]:bg-subtle`}>
                  {body}
                </Link>
              ) : (
                <div key={h.date} className={row}>{body}</div>
              );
            })}
          </Card>
        )}
      </section>
    </div>
  );
}

function Rows({ item }: { item: DayCloseItem }) {
  if (item.key === "tomorrow") {
    return <ul className="mt-1 space-y-1 text-sm tabular-nums text-ink-soft">{tomorrowLines(item).map((l) => <li key={l}>{l}</li>)}</ul>;
  }
  const hidden = Math.max(item.rows.length, item.count) - Math.min(item.rows.length, ROWS_SHOWN);
  if (item.rows.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1">
      {item.rows.slice(0, ROWS_SHOWN).map((row, i) => (
        <li key={row.id ?? i} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-ink-soft">
          <span className="min-w-0 break-words">{row.text}</span>
          {row.detail && <span className="text-[13px] tabular-nums text-muted">{row.detail}</span>}
        </li>
      ))}
      {hidden > 0 && <li className="text-[13px] text-muted">{hidden} tane daha</li>}
    </ul>
  );
}
