"use client";

import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Download, FileOutput, Printer, Send, Sheet } from "lucide-react";
import { ApiClientError, exportTimesheet, sendTimesheets } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayShort, formatMonthYear, formatTime, formatWeekdayShort } from "@/lib/date";
import { formatDuration, formatNumber } from "@/lib/format";
import { shiftMonth } from "@/lib/hours";
import { approvalText, cellMark, type CellMark } from "@/lib/month-end";
import { TIME_OFF_TYPE } from "@/lib/status";
import { HolidayKind, TimesheetFlag, TimesheetState, type TimesheetCellDto, type TimesheetDto, type TimesheetPersonDto } from "@/lib/types";
import { useReveal } from "@/lib/use-reveal";
import {
  ActionMenu, Alert, Button, ButtonLink, Card, EmptyState, PageHeader, PeriodLabel, PeriodNav, SegmentedControl, useConfirm,
} from "@/components/ui";
import PrintSheet from "@/components/print/PrintSheet";

const LEGEND =
  "Günler saat olarak yazılır (8,50 = 8 saat 30 dakika), mola düşülmüştür. Yİ: yıllık izin (takvim günü), Üİ: ücretsiz izin, R: rapor, M: mazeret, D: gelmedi, ?: çıkışı eksik ya da onay bekleyen kayıt, •: resmî tatil.";

// Toplam sütunları. "Toplam" günlerin yanında hep görünür, ötekiler yana kaydırınca gelir.
const TOTALS: { label: string; short: string; value: (p: TimesheetPersonDto) => number }[] = [
  { label: "Toplam saat", short: "Toplam", value: (p) => p.totalHours },
  { label: "Fazla mesai", short: "Fazla", value: (p) => p.overtimeHours },
  { label: "Çalışılan gün", short: "Gün", value: (p) => p.workedDays },
  { label: "Yıllık izin", short: "Yİ", value: (p) => p.annualLeaveDays },
  { label: "Rapor", short: "R", value: (p) => p.sickDays },
];
const totalText = (n: number) => (n === 0 ? "" : formatNumber(n));

const weekend = (day: number) => day === 0 || day === 6;

const MARK: Record<CellMark["kind"], string> = {
  empty: "",
  hours: "text-ink",
  leave: "rounded bg-info-soft px-1 text-info-ink",
  absent: "font-semibold text-danger-ink",
  missing: "font-semibold text-warning-ink",
  pending: "font-semibold text-warning-ink",
};

/** İpucu ve ekran okuyucu metni: giriş, çıkış, mola ya da neden boş. */
function cellTitle(c: TimesheetCellDto): string {
  const parts: string[] = [];
  if (c.firstIn) parts.push(`${formatTime(c.firstIn)}–${c.lastOut ? formatTime(c.lastOut) : "?"}`);
  if (c.breakMinutes > 0) parts.push(`${formatDuration(c.breakMinutes)} mola`);
  if (c.leave !== null) parts.push(TIME_OFF_TYPE[c.leave] ?? "İzin");
  if (c.flag === TimesheetFlag.MissingOut) parts.push("Çıkış girilmemiş");
  if (c.flag === TimesheetFlag.Pending) parts.push("Onay bekliyor");
  if (c.flag === TimesheetFlag.Absent) parts.push("Gelmedi");
  return `${formatDayShort(c.date)}: ${parts.join(", ")}`;
}

export default function TimesheetBoard({
  data,
  month,
  isCurrent,
  branches,
  branchId,
  branchName,
  allBranches,
  canFixHours,
  canPay,
  meId,
}: {
  data: TimesheetDto;
  month: string; // yyyy-MM
  isCurrent: boolean;
  branches: number;
  branchId: string; // üstteki seçicinin şubesi
  branchName: string | null;
  allBranches: boolean;
  canFixHours: boolean;
  canPay: boolean; // bordro dosyası ücret izni ister
  meId: string;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState<"send" | "export" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ sent: number; skipped: { name: string; reason: string }[] } | null>(null);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const feedbackRef = useReveal(error ?? result);

  const monthLabel = formatMonthYear(`${month}-01`);
  const sendable = data.people.filter((p) => p.canSend);
  const href = (m: string, all = allBranches) => `/cetvel?month=${m}${all ? "&sube=tumu" : ""}`;
  // Süren ayın dosyası hazırlanmaz: sayfa geçen ayla açılır.
  const payrollHref = `/cetvel/bordro-dosyasi${isCurrent ? "" : `?month=${month}`}`;
  const title = [data.businessName, data.branchName].filter(Boolean).join(" · ");
  // Klavye tabloya tek durakla girer, oklarla gezilir.
  const firstCell = data.people.flatMap((p, r) => p.cells.map((c, i) => (cellMark(c).text ? `${r}-${i}` : null))).find(Boolean) ?? null;
  const tabbed = active ?? firstCell;

  async function send() {
    const ok = await confirm({
      title: "Saatler onaya gönderilsin mi?",
      description: `${sendable.length} kişi ${monthLabel} saatlerini kontrol edip onaylaması için bildirim alacak.`,
      confirmLabel: "Onaya gönder",
    });
    if (!ok) return;
    setBusy("send");
    setError(null);
    setResult(null);
    try {
      if (allBranches || branches < 2) setResult(await sendTimesheets(month));
      else {
        // Şube görünümünde yalnız listedekilere gider; eksiği olanlar burada söylenir.
        const res = await sendTimesheets(month, sendable.map((p) => p.userId));
        const blocked = data.people.flatMap((p) => {
          if (p.userId === meId || p.approval.state === TimesheetState.Waiting || p.approval.state === TimesheetState.Approved) return [];
          const flag = p.cells.find((c) => c.flag === TimesheetFlag.MissingOut || c.flag === TimesheetFlag.Pending)?.flag;
          return flag ? [{ name: p.fullName, reason: flag === TimesheetFlag.MissingOut ? "Çıkışı girilmemiş kayıt var." : "Onay bekleyen giriş-çıkış ya da mola var." }] : [];
        });
        setResult({ sent: res.sent, skipped: [...res.skipped, ...blocked] });
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Cetvel gönderilemedi.");
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    setBusy("export");
    setError(null);
    try {
      await exportTimesheet(month, allBranches ? undefined : branchId);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Excel indirilemedi.");
    } finally {
      setBusy(null);
    }
  }

  function show(el: HTMLElement, text: string) {
    const box = el.getBoundingClientRect();
    setTip({ text, x: Math.min(Math.max(box.left + box.width / 2, 110), window.innerWidth - 110), y: box.top });
  }

  function move(e: KeyboardEvent<HTMLTableElement>) {
    if (e.key === "Escape") return setTip(null);
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    const from = (e.target as HTMLElement).dataset.cell;
    if (!step || !from) return;
    e.preventDefault();
    let [r, c] = from.split("-").map(Number);
    while (r >= 0 && r < data.people.length && c >= 0 && c < data.days.length) {
      r += step[0];
      c += step[1];
      const next = e.currentTarget.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`);
      if (next) return next.focus();
    }
  }

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Puantaj Cetveli"
          description="Kişi kişi, gün gün çalışılan saatler ve izinler."
          actions={
            <>
              <PeriodNav label="Ay" className="max-sm:min-w-0 max-sm:flex-1 max-sm:justify-between">
                <ButtonLink href={href(shiftMonth(month, -1))} variant="ghost" iconOnly aria-label="Önceki ay" title="Önceki ay">
                  <ChevronLeft />
                </ButtonLink>
                <PeriodLabel>{monthLabel}</PeriodLabel>
                {isCurrent ? (
                  <span className="size-10 desk:size-9" />
                ) : (
                  <ButtonLink href={href(shiftMonth(month, 1))} variant="ghost" iconOnly aria-label="Sonraki ay" title="Sonraki ay">
                    <ChevronRight />
                  </ButtonLink>
                )}
              </PeriodNav>
              {sendable.length > 0 && (
                <Button type="button" leftIcon={<Send />} loading={busy === "send"} onClick={send}>Onaya gönder</Button>
              )}
              {canPay && (
                <ButtonLink href={payrollHref} variant="secondary" className="max-sm:hidden!" leftIcon={<FileOutput />}>
                  Bordro dosyası
                </ButtonLink>
              )}
              <Button type="button" variant="secondary" className="max-sm:hidden!" leftIcon={<Download />} loading={busy === "export"} disabled={data.people.length === 0} onClick={download}>
                Excel indir
              </Button>
              <Button type="button" variant="secondary" className="max-sm:hidden!" leftIcon={<Printer />} disabled={data.people.length === 0} onClick={() => window.print()}>
                Yazdır
              </Button>
              {(data.people.length > 0 || canPay) && (
                <div className="sm:hidden">
                  <ActionMenu
                    label="Cetvel işlemleri"
                    items={[
                      ...(canPay ? [{ label: "Bordro dosyası", icon: <FileOutput />, onSelect: () => router.push(payrollHref) }] : []),
                      ...(data.people.length > 0
                        ? [
                            { label: "Excel indir", icon: <Download />, onSelect: download },
                            { label: "Yazdır", icon: <Printer />, onSelect: () => window.print() },
                          ]
                        : []),
                    ]}
                  />
                </div>
              )}
            </>
          }
        >
          {branches > 1 && (
            <SegmentedControl<string>
              label="Şube"
              value={allBranches ? "all" : "one"}
              onChange={(v) => router.push(href(month, v === "all"))}
              options={[
                { value: "one", label: branchName ?? "Seçili şube" },
                { value: "all", label: "Bütün şubeler" },
              ]}
            />
          )}
        </PageHeader>

        <div className="space-y-4">
          {error && <Alert ref={feedbackRef} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          {result && (
            <Alert ref={feedbackRef} tone={result.skipped.length ? "warning" : "success"} onDismiss={() => setResult(null)}>
              <p>{result.sent > 0 ? `${result.sent} kişiye gönderildi.` : "Kimseye gönderilmedi."}</p>
              {result.skipped.length > 0 && (
                <ul className="mt-1">
                  {result.skipped.map((s) => (
                    <li key={s.name}>{s.name}: {s.reason}</li>
                  ))}
                </ul>
              )}
            </Alert>
          )}
          {isCurrent && <p className="text-[13px] text-muted">Ay sürüyor. Cetvel ay bitince onaya gönderilir.</p>}

          {data.people.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Sheet />}
                title="Bu ay cetvele girecek kimse yok"
                description="Ekibe kişi ekleyip giriş-çıkış yapıldıkça cetvel burada dolar."
              />
            </Card>
          ) : (
            <>
              <Card className="overflow-hidden max-sm:hidden">
                <div className="relative overflow-x-auto" onScroll={() => setTip(null)}>
                  <table className="w-full border-separate border-spacing-0 text-left text-[13px] tabular-nums" onKeyDown={move}>
                    <caption className="sr-only">{monthLabel} puantaj cetveli</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="sticky left-0 z-10 min-w-40 border-b border-line bg-subtle px-4 py-2 text-xs font-medium text-muted">Personel</th>
                        {data.days.map((d) => {
                          const holiday = d.holiday === HolidayKind.None ? null : d.holiday === HolidayKind.Half ? "Yarım gün resmî tatil" : "Resmî tatil";
                          return (
                            <th key={d.date} scope="col" title={holiday ?? undefined} className={cn("min-w-11 border-b border-line px-1 py-1.5 text-center text-xs font-medium text-muted", weekend(d.dayOfWeek) ? "bg-subtle" : "bg-surface")}>
                              <span className="block text-ink">{Number(d.date.slice(8))}</span>
                              <span className="block text-[11px] font-normal">{formatWeekdayShort(d.date)}</span>
                              <span aria-hidden="true" className={cn("mx-auto block size-1.5 rounded-full", holiday && "bg-danger")} />
                              {holiday && <span className="sr-only">{holiday}</span>}
                            </th>
                          );
                        })}
                        {TOTALS.map((t) => (
                          <th key={t.label} scope="col" className={cn("min-w-18 border-b border-line bg-subtle px-3 text-right text-xs font-medium text-muted", t.short === "Toplam" && "sticky right-0 z-10 border-l")}>
                            {t.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.people.map((p, r) => (
                        <tr key={p.userId}>
                          <th scope="row" className="sticky left-0 z-10 border-b border-line bg-surface px-4 py-2 align-top font-normal">
                            <span className="block text-sm font-medium text-ink">{p.fullName}</span>
                            <Approval person={p} />
                          </th>
                          {p.cells.map((c, i) => {
                            const mark = cellMark(c);
                            const text = mark.text ? cellTitle(c) : "";
                            const props = {
                              "data-cell": `${r}-${i}`,
                              "aria-label": text,
                              tabIndex: tabbed === `${r}-${i}` ? 0 : -1,
                              className: "flex h-10 w-full items-center justify-center rounded-sm focus-visible:-outline-offset-2!",
                              onMouseEnter: (e: { currentTarget: HTMLElement }) => show(e.currentTarget, text),
                              onMouseLeave: () => setTip(null),
                              onFocus: (e: { currentTarget: HTMLElement }) => { setActive(`${r}-${i}`); show(e.currentTarget, text); },
                              onBlur: () => setTip(null),
                            };
                            const face = <span className={MARK[mark.kind]}>{mark.text}</span>;
                            return (
                              <td key={c.date} className={cn("border-b border-line p-0 text-center", weekend(data.days[i].dayOfWeek) && "bg-subtle")}>
                                {!mark.text ? null : canFixHours && (mark.kind === "missing" || mark.kind === "pending") ? (
                                  <Link href={`/timeclock?from=${c.date}&to=${c.date}&kisi=${p.userId}`} {...props}>{face}</Link>
                                ) : (
                                  <button type="button" {...props}>{face}</button>
                                )}
                              </td>
                            );
                          })}
                          {TOTALS.map((t) => (
                            <td key={t.label} className={cn("border-b border-line bg-surface px-3 text-right", t.short === "Toplam" ? "sticky right-0 z-10 border-l font-semibold text-ink" : "text-ink-soft")}>
                              {totalText(t.value(p))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <ul className="space-y-3 sm:hidden">
                {data.people.map((p) => (
                  <li key={p.userId}>
                    <Card className="overflow-hidden">
                      <div className="flex items-start justify-between gap-3 px-4 py-3.5">
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{p.fullName}</p>
                          <Approval person={p} />
                        </div>
                        <p className="shrink-0 text-right">
                          <span className="block text-xl font-semibold tabular-nums text-ink">{formatNumber(p.totalHours)} sa</span>
                          <span className="block text-xs tabular-nums text-muted">
                            {p.workedDays} gün{p.overtimeHours > 0 && `, ${formatNumber(p.overtimeHours)} sa fazla mesai`}
                          </span>
                        </p>
                      </div>
                      <details className="group border-t border-line">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-[13px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                          Gün gün
                          <ChevronDown aria-hidden="true" className="size-4 text-faint transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                        </summary>
                        <ul className="divide-y divide-line bg-subtle/60">
                          {p.cells.map((c) => {
                            const mark = cellMark(c);
                            if (!mark.text) return null;
                            return (
                              <li key={c.date} className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]">
                                <span className="text-muted">{cellTitle(c)}</span>
                                {canFixHours && (mark.kind === "missing" || mark.kind === "pending") ? (
                                  <Link href={`/timeclock?from=${c.date}&to=${c.date}&kisi=${p.userId}`} className={cn("inline-flex min-h-10 min-w-10 items-center justify-end tabular-nums underline underline-offset-4", MARK[mark.kind])}>
                                    {mark.text}
                                  </Link>
                                ) : (
                                  <span className={cn("tabular-nums", MARK[mark.kind])}>{mark.text}</span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    </Card>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted">{LEGEND}</p>
            </>
          )}
        </div>
      </div>

      {tip && (
        <p aria-hidden="true" style={{ left: tip.x, top: tip.y - 6 }} className="pointer-events-none fixed z-50 w-max max-w-52 -translate-x-1/2 -translate-y-full rounded-md bg-espresso px-2.5 py-1.5 text-xs text-foam shadow-float print:hidden">
          {tip.text}
        </p>
      )}

      {data.people.length > 0 && (
        <PrintSheet wide>
          <table className="ui-print-grid">
            <colgroup>
              <col style={{ width: "10%" }} />
              {data.days.map((d) => <col key={d.date} />)}
              {TOTALS.map((t) => <col key={t.label} style={{ width: "3.2%" }} />)}
              <col style={{ width: "6%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="title" colSpan={data.days.length + TOTALS.length + 2}>
                  {title}: {monthLabel} puantaj cetveli
                </th>
              </tr>
              <tr>
                <th className="name">Ad soyad</th>
                {data.days.map((d) => (
                  <th key={d.date} className={weekend(d.dayOfWeek) ? "off" : undefined}>
                    {Number(d.date.slice(8))}{d.holiday !== HolidayKind.None && "•"}
                  </th>
                ))}
                {TOTALS.map((t) => <th key={t.label}>{t.short}</th>)}
                <th>İmza</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((p) => (
                <tr key={p.userId}>
                  <td className="name">{p.fullName}</td>
                  {p.cells.map((c, i) => (
                    <td key={c.date} className={weekend(data.days[i].dayOfWeek) ? "off" : undefined}>{cellMark(c).text}</td>
                  ))}
                  {TOTALS.map((t) => <td key={t.label}>{totalText(t.value(p))}</td>)}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: "7pt", marginTop: "4pt" }}>{LEGEND}</p>
        </PrintSheet>
      )}
      {confirmDialog}
    </>
  );
}

function Approval({ person }: { person: TimesheetPersonDto }) {
  const a = person.approval;
  const tone =
    a.state === TimesheetState.Approved ? "text-success-ink" : a.state === TimesheetState.Disputed || a.state === TimesheetState.Outdated ? "text-warning-ink" : "text-muted";
  if (a.state === TimesheetState.NotSent) return null;
  if (a.state !== TimesheetState.Disputed) return <span className={cn("block text-xs", tone)}>{approvalText(a)}</span>;
  return (
    <details className="text-xs">
      <summary className={cn("flex min-h-10 cursor-pointer items-center underline underline-offset-4 desk:min-h-6", tone)}>{approvalText(a)}</summary>
      <span className="block max-w-56 pb-1 text-muted wrap-anywhere">
        {a.disputedDay && `${formatDayShort(a.disputedDay)}: `}
        {a.note}
      </span>
    </details>
  );
}
