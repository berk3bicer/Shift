"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ChartColumn, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDayRange, formatMonthYear } from "@/lib/date";
import { formatDuration, formatNumber } from "@/lib/format";
import { shiftMonth } from "@/lib/hours";
import type { Hours, HoursReport, ReportWeek } from "@/lib/hours-report";
import { positionTone } from "@/lib/position-color";
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, PeriodLabel, PeriodNav } from "@/components/ui";

const NONE: Hours = { total: 0, overtime: 0 };
const hrefFor = (month: string) => `/reports?month=${month}`;
// Personelin "Saatlerim" ekranıyla aynı dil: "8,48 sa" değil "8 sa 29 dk".
const asTime = (h: number) => formatDuration(Math.round(h * 60));
const dayNo = (iso: string) => String(Number(iso.slice(8, 10)));
const describe = (h: Hours) => `${asTime(h.total)}${h.overtime > 0 ? `, ${asTime(h.overtime)} fazla mesai` : ""}`;

// Ayın saatleri: solda haftalar, sağda pozisyon bantlarının altında kişiler. Haftaya tıklayınca
// kişiler o haftanın saatiyle görünür (fazla mesai haftalık doğduğu için "kim, hangi hafta").
// İki grafikte de fazla mesai aynı koyu renktir; kişi çubuğunun kalanı pozisyonun rengidir.
export default function HoursReportBoard({ report, month, isCurrent, thresholdHours, openRecords }: {
  report: HoursReport;
  month: string;
  isCurrent: boolean;
  thresholdHours: number;
  openRecords: number; // çıkışı eksik ya da karar bekleyen kayıt
}) {
  const [selected, setSelected] = useState<ReportWeek | null>(null);
  const monthName = formatMonthYear(`${month}-01`);
  const hoursOf = (p: HoursReport["groups"][number]["people"][number]) => (selected ? (p.byWeek[selected.start] ?? NONE) : p);
  const longest = Math.max(1, ...report.groups.flatMap((g) => g.people.map((p) => hoursOf(p).total)));

  return (
    <>
      <PageHeader
        title="Raporlar"
        description="Ekibin çalıştığı saatler, puantaj kayıtlarından."
        actions={
          <PeriodNav label="Ay" className="max-sm:w-full max-sm:justify-between">
            <ButtonLink href={hrefFor(shiftMonth(month, -1))} variant="ghost" iconOnly aria-label="Önceki ay" title="Önceki ay">
              <ChevronLeft />
            </ButtonLink>
            <PeriodLabel>{monthName}</PeriodLabel>
            {isCurrent ? (
              <span className="size-10 desk:size-9" />
            ) : (
              <ButtonLink href={hrefFor(shiftMonth(month, 1))} variant="ghost" iconOnly aria-label="Sonraki ay" title="Sonraki ay">
                <ChevronRight />
              </ButtonLink>
            )}
          </PeriodNav>
        }
      />

      {openRecords > 0 && (
        <Alert tone="warning" className="mb-4">
          {openRecords} açık kayıt var (çıkışı eksik ya da onay bekliyor), aşağıdaki saatler eksik olabilir.{" "}
          <Link href={`/timeclock?month=${month}`} className="font-medium underline underline-offset-2">Puantaj’da bak</Link>
        </Alert>
      )}

      {report.total <= 0 ? (
        <EmptyState
          bordered
          icon={<ChartColumn />}
          title={`${monthName} için kayıt yok`}
          description="Ekip giriş ve çıkış yaptıkça saatler burada toplanır."
          action={<ButtonLink href={hrefFor(shiftMonth(month, -1))} variant="secondary">Önceki aya bak</ButtonLink>}
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <Card className="px-5 py-4">
            <p className="text-[13px] text-muted">Toplam</p>
            <p className="mt-0.5 text-title text-ink">{asTime(report.total)}</p>
            <p className="mt-0.5 text-[13px] text-muted">{report.overtime > 0 ? `${asTime(report.overtime)} fazla mesai` : "Fazla mesai yok"}</p>
            <WeekColumns weeks={report.weeks} selected={selected} onSelect={setSelected} />
            <p className="mt-2 text-[13px] text-muted">Tek haftayı görmek için sütununa tıkla.</p>
            {report.overtime > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px] text-muted">
                <p className="flex items-center gap-1.5 text-ink">
                  <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-espresso" />
                  Fazla mesai
                </p>
                <p>Haftada {formatNumber(thresholdHours)} saati geçen süre fazla mesai sayılır.</p>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex min-h-13 items-center justify-between gap-3 px-4 py-2">
              <h2 aria-live="polite" className="text-heading text-ink">
                {selected ? formatDayRange(selected.from, selected.to) : "Kişiler"}
              </h2>
              {selected && <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(null)}>Bütün ay</Button>}
            </div>
            {report.groups.map((g) => (
              <section key={g.id} aria-label={g.name} style={{ "--tone": g.id === "yok" ? "var(--color-muted)" : positionTone(g.color) } as CSSProperties}>
                <h3 className="bg-tone-soft px-4 py-2 text-sm font-semibold text-tone-ink">{g.name}</h3>
                <ul className="py-1.5">
                  {g.people.map((p) => {
                    const h = hoursOf(p);
                    return (
                      <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-2 sm:grid-cols-[11rem_minmax(0,1fr)_9rem]">
                        <p className="text-sm font-medium text-ink">{p.name}</p>
                        <div aria-hidden="true" className="flex h-4 gap-0.5 max-sm:order-last max-sm:col-span-2 max-sm:h-2.5">
                          <Bar share={(h.total - h.overtime) / longest} className="bg-(--tone)" last={h.overtime <= 0} />
                          <Bar share={h.overtime / longest} className="bg-espresso" last />
                        </div>
                        <p className="text-right text-sm tabular-nums text-ink">
                          {h.total > 0 ? <span className="font-medium">{asTime(h.total)}</span> : <span className="text-muted">Kayıt yok</span>}
                          {h.overtime > 0 && <span className="block text-xs text-muted">{asTime(h.overtime)} fazla mesai</span>}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {!selected && report.missing.length > 0 && (
              <p className="border-t border-line px-4 py-3 text-[13px] text-muted">Bu ay kaydı olmayanlar: {report.missing.join(", ")}.</p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

function Bar({ share, last, className }: { share: number; last: boolean; className: string }) {
  if (share <= 0) return null;
  return <span className={cn("h-full", last && "rounded-r", className)} style={{ width: `${share * 100}%` }} />;
}

function WeekColumns({ weeks, selected, onSelect }: { weeks: ReportWeek[]; selected: ReportWeek | null; onSelect: (w: ReportWeek | null) => void }) {
  const highest = Math.max(1, ...weeks.map((w) => w.total));
  return (
    <div role="group" aria-label="Haftalar" className="mt-4 flex gap-1">
      {weeks.map((w) => {
        const active = selected?.start === w.start;
        const part = (value: number) => ({ height: `${(value / highest) * 100}%` });
        return (
          <button
            key={w.start}
            type="button"
            aria-pressed={active}
            aria-label={`${formatDayRange(w.from, w.to)}: ${w.total > 0 ? describe(w) : "kayıt yok"}`}
            disabled={w.total <= 0}
            onClick={() => onSelect(active ? null : w)}
            className={cn("flex min-w-0 flex-1 flex-col items-center rounded-lg px-0.5 pb-1.5 pt-2 transition-colors", active ? "bg-ink/[0.07]" : "enabled:hover:bg-subtle")}
          >
            <span className="flex h-32 w-full flex-col items-center justify-end">
              {w.total > 0 && <span className="mb-1 text-xs font-medium tabular-nums text-ink">{Math.round(w.total)}</span>}
              {w.overtime > 0 && <span className="mb-0.5 w-6 rounded-t bg-espresso" style={part(w.overtime)} />}
              {w.total > 0 && <span className={cn("w-6 bg-mocha", w.overtime <= 0 && "rounded-t")} style={part(w.total - w.overtime)} />}
            </span>
            <span aria-hidden="true" className="h-px w-full bg-line-strong" />
            <span className={cn("mt-1.5 whitespace-nowrap text-xs tabular-nums", active ? "font-medium text-ink" : "text-muted")}>
              {w.from === w.to ? dayNo(w.from) : `${dayNo(w.from)}–${dayNo(w.to)}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}
