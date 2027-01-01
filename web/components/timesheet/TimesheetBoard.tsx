"use client";

import Link from "next/link";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Download, FileOutput, Printer, Send, Sheet } from "lucide-react";
import { ApiClientError, exportTimesheet, sendTimesheets } from "@/lib/api-client";
import { rememberBranch } from "@/lib/branchCookie";
import { cn } from "@/lib/cn";
import { formatDayShort, formatMonthYear, formatTime, formatWeekdayShort } from "@/lib/date";
import { formatDuration, formatNumber } from "@/lib/format";
import { shiftMonth } from "@/lib/hours";
import { approvalText, cellMark, legendText, openRows, type CellMark } from "@/lib/month-end";
import { TIME_OFF_TYPE } from "@/lib/status";
import { HolidayKind, TimesheetFlag, TimesheetState, type TimesheetCellDto, type TimesheetDto, type TimesheetOpenDto, type TimesheetPersonDto } from "@/lib/types";
import { useReveal } from "@/lib/use-reveal";
import {
  ActionMenu, Alert, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, PeriodLabel, PeriodNav, SegmentedControl, useConfirm,
} from "@/components/ui";
import PrintSheet from "@/components/print/PrintSheet";

type Total = { label: string; short: string; value: (p: TimesheetPersonDto) => number | null };

// Toplam sütunları. "Toplam" günlerin yanında hep görünür, ötekiler yana kaydırınca gelir.
// İzin sütunları bakanın görebildiği kadardır; türü kapalı izinler "İzinli" sütununda toplanır.
function totalsFor(data: TimesheetDto): Total[] {
  const away = !data.seesLeaveType || data.people.some((p) => p.awayDays > 0);
  return [
    { label: "Toplam saat", short: "Toplam", value: (p) => p.totalHours },
    { label: "Fazla mesai", short: "Fazla", value: (p) => p.overtimeHours },
    { label: "Çalışılan gün", short: "Gün", value: (p) => p.workedDays },
    ...(data.seesLeaveType ? [{ label: "Yıllık izin", short: "Yİ", value: (p: TimesheetPersonDto) => p.annualLeaveDays }] : []),
    ...(data.seesSick ? [{ label: "Rapor", short: "R", value: (p: TimesheetPersonDto) => p.sickDays }] : []),
    ...(away ? [{ label: "İzinli", short: "İ", value: (p: TimesheetPersonDto) => p.awayDays }] : []),
  ];
}

const NO_OVERTIME = "Fazla mesai işletme toplamında";
const totalText = (n: number | null) => (n === null || n === 0 ? "" : formatNumber(n));

/** "Merkez 4 sa, Kadıköy 3 sa"; tek şubede çalışanda boş. */
const branchText = (p: TimesheetPersonDto) => p.branchHours.map((b) => `${b.name} ${formatNumber(b.hours)}\u00a0sa`).join(", ");

/** "02.12.2026 14:05" */
const stamp = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)} ${formatTime(iso)}`;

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
  else if (c.minutes > 0) parts.push("Başka şubede çalıştı"); // öteki şubenin saati yöneticiye gelmez
  if (c.breakMinutes > 0) parts.push(`${formatDuration(c.breakMinutes)} mola`);
  if (c.leave !== null) parts.push(TIME_OFF_TYPE[c.leave] ?? "İzin");
  if (c.away) parts.push("İzinli");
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
  owner,
  canOpenClocks,
  canExport,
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
  owner: boolean;
  canOpenClocks: boolean; // açık kayıttan Puantaj'a gidebilir
  canExport: boolean; // Excel ve yazdırma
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
  // Hücreden Puantaj'a: aynı günde en önemli kayıt kazanır.
  const records = new Map(openRows(data.open).reverse().map((o) => [`${o.userId}|${o.date}`, o]));
  const totals = totalsFor(data);
  const legend = legendText(data);
  const branchView = !allBranches && branches > 1;
  const title = [data.businessName, data.branchName].filter(Boolean).join(" · ");
  // Klavye tabloya tek durakla girer, oklarla gezilir.
  const firstCell = data.people.flatMap((p, r) => p.cells.map((c, i) => (cellMark(c).text ? `${r}-${i}` : null))).find(Boolean) ?? null;
  const tabbed = active ?? firstCell;

  async function send() {
    const ok = await confirm({
      title: "Saatler onaya gönderilsin mi?",
      description: `${sendable.length} kişi ${monthLabel} saatlerini kontrol edip onaylaması için bildirim alacak.${branchView ? " Çalışan ayın tamamını, bütün şubelerindeki saatleriyle görür." : ""}`,
      confirmLabel: "Onaya gönder",
    });
    // Boş liste kimseye gitmez: istek atılmaz.
    if (!ok || sendable.length === 0) return;
    setBusy("send");
    setError(null);
    setResult(null);
    try {
      if (!branchView) setResult(await sendTimesheets(month));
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
      await exportTimesheet(month, allBranches ? undefined : branchId, data.draft !== null);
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
              {canExport && (
                <>
                  <Button type="button" variant="secondary" className="max-sm:hidden!" leftIcon={<Download />} loading={busy === "export"} disabled={data.people.length === 0} onClick={download}>
                    Excel indir
                  </Button>
                  <Button type="button" variant="secondary" className="max-sm:hidden!" leftIcon={<Printer />} disabled={data.people.length === 0} onClick={() => window.print()}>
                    Yazdır
                  </Button>
                </>
              )}
              {((canExport && data.people.length > 0) || canPay) && (
                <div className="sm:hidden">
                  <ActionMenu
                    label="Cetvel işlemleri"
                    items={[
                      ...(canPay ? [{ label: "Bordro dosyası", icon: <FileOutput />, onSelect: () => router.push(payrollHref) }] : []),
                      ...(canExport && data.people.length > 0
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
                { value: "all", label: owner ? "Bütün şubeler" : "Şubelerim" },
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
          <ReviewList data={data} draft={isCurrent ? null : data.draft} canOpenClocks={canOpenClocks} branchId={branchId} />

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
                        {totals.map((t) => (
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
                            {p.branchHours.length > 0 && <span className="block text-xs text-muted">{branchText(p)}</span>}
                            <Approval person={p} />
                          </th>
                          {p.cells.map((c, i) => {
                            const mark = cellMark(c);
                            const record = records.get(`${p.userId}|${c.date}`);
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
                                {!mark.text ? null : canOpenClocks && record?.branchId ? (
                                  <Link {...recordLink(record, data, branchId, router)} {...props}>{face}</Link>
                                ) : (
                                  <button type="button" {...props}>{face}</button>
                                )}
                              </td>
                            );
                          })}
                          {totals.map((t) => {
                            const value = t.value(p);
                            return (
                              <td key={t.label} title={value === null ? NO_OVERTIME : undefined} className={cn("border-b border-line bg-surface px-3 text-right", t.short === "Toplam" ? "sticky right-0 z-10 border-l font-semibold text-ink" : "text-ink-soft")}>
                                {value === null ? <><span aria-hidden="true" className="text-faint">—</span><span className="sr-only">{NO_OVERTIME}</span></> : totalText(value)}
                              </td>
                            );
                          })}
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
                          {p.branchHours.length > 0 && <p className="text-xs text-muted">{branchText(p)}</p>}
                          <Approval person={p} />
                        </div>
                        <p className="shrink-0 text-right">
                          <span className="block text-xl font-semibold tabular-nums text-ink">{formatNumber(p.totalHours)} sa</span>
                          <span className="block text-xs tabular-nums text-muted">
                            {p.workedDays} gün{(p.overtimeHours ?? 0) > 0 && `, ${formatNumber(p.overtimeHours!)} sa fazla mesai`}
                          </span>
                          {p.overtimeHours === null && <span className="block text-xs text-muted">{NO_OVERTIME}</span>}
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
                            const record = records.get(`${p.userId}|${c.date}`);
                            if (!mark.text) return null;
                            return (
                              <li key={c.date} className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]">
                                <span className="text-muted">{cellTitle(c)}</span>
                                {canOpenClocks && record?.branchId ? (
                                  <Link {...recordLink(record, data, branchId, router)} className={cn("inline-flex min-h-10 min-w-10 items-center justify-end tabular-nums underline underline-offset-4", MARK[mark.kind])}>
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
              <p className="text-xs text-muted">{data.scopeNote && `${data.scopeNote} `}{legend}</p>
            </>
          )}
        </div>
      </div>

      {tip && (
        <p aria-hidden="true" style={{ left: tip.x, top: tip.y - 6 }} className="pointer-events-none fixed z-50 w-max max-w-52 -translate-x-1/2 -translate-y-full rounded-md bg-espresso px-2.5 py-1.5 text-xs text-foam shadow-float print:hidden">
          {tip.text}
        </p>
      )}

      {canExport && data.people.length > 0 && (
        <PrintSheet wide>
          <table className="ui-print-grid">
            <colgroup>
              <col style={{ width: "10%" }} />
              {data.days.map((d) => <col key={d.date} />)}
              {totals.map((t) => <col key={t.label} style={{ width: "3.2%" }} />)}
              <col style={{ width: "6%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="title" colSpan={data.days.length + totals.length + 2}>
                  {title}: {monthLabel} puantaj cetveli{data.draft && " (Taslak)"}
                </th>
              </tr>
              <tr>
                <th className="name">Ad soyad</th>
                {data.days.map((d) => (
                  <th key={d.date} className={weekend(d.dayOfWeek) ? "off" : undefined}>
                    {Number(d.date.slice(8))}{d.holiday !== HolidayKind.None && "•"}
                  </th>
                ))}
                {totals.map((t) => <th key={t.label}>{t.short}</th>)}
                <th>İmza</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((p) => (
                <tr key={p.userId}>
                  <td className="name">
                    {p.fullName}
                    {p.branchHours.length > 0 && <span style={{ display: "block", fontSize: "5.5pt" }}>{branchText(p)}</span>}
                  </td>
                  {p.cells.map((c, i) => (
                    <td key={c.date} className={weekend(data.days[i].dayOfWeek) ? "off" : undefined} style={cellMark(c).kind === "pending" ? { fontSize: "5.5pt", padding: 0 } : undefined}>{cellMark(c).text}</td>
                  ))}
                  {totals.map((t) => <td key={t.label}>{totalText(t.value(p))}</td>)}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: "7pt", marginTop: "4pt" }}>
            {data.draft && `${data.draft}. Kesin sayma. `}
            {data.preparedBy} hazırladı, {stamp(data.preparedAt)}. {data.scopeNote && `${data.scopeNote} `}{legend}
          </p>
        </PrintSheet>
      )}
      {confirmDialog}
    </>
  );
}

// Kayıt başka şubedeyse Puantaj o şubeyle açılır (bildirimdeki gibi); yoksa sayfada görünmezdi.
// Tarihsiz itiraz ayın tamamıyla açılır.
function recordLink(o: TimesheetOpenDto, data: TimesheetDto, branchId: string, router: ReturnType<typeof useRouter>) {
  const href = `/timeclock?from=${o.date ?? data.from}&to=${o.date ?? data.to}&kisi=${o.userId}`;
  return {
    href,
    onClick: (e: MouseEvent) => {
      if (!o.branchId || o.branchId === branchId) return;
      rememberBranch(o.branchId);
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      router.push(href);
      router.refresh(); // üstteki seçici de yeni şubeyi yazsın
    },
  };
}

const KIND_LABEL: Partial<Record<TimesheetFlag, string>> = {
  [TimesheetFlag.MissingOut]: "Çıkış girilmemiş",
  [TimesheetFlag.Pending]: "Karar bekliyor",
  [TimesheetFlag.Disputed]: "İtiraz",
  [TimesheetFlag.LeaveClash]: "İzinli ama giriş yapmış",
  [TimesheetFlag.MissedShift]: "Vardiyada giriş yok",
  [TimesheetFlag.Unplanned]: "Vardiyasız giriş",
};

function reviewText(o: TimesheetOpenDto): string {
  switch (o.flag) {
    case TimesheetFlag.MissingOut: return "çıkış saati girilmemiş";
    case TimesheetFlag.Disputed: return "itiraz etti";
    case TimesheetFlag.LeaveClash: return "izinli görünüyor ama giriş yapmış";
    case TimesheetFlag.Unplanned: return "o gün vardiyası yoktu, giriş yapmış";
    case TimesheetFlag.MissedShift: return `${formatTime(o.checkIn!)}–${formatTime(o.checkOut!)} vardiyasında giriş yok`;
    default: return "yönetici kararı bekliyor";
  }
}

// Açık kayıtlar, itirazlar ve uyarılar; ilk beşi görünür. draft: biten ayda çıktıyı taslak yapan cümle.
function ReviewList({ data, draft, canOpenClocks, branchId }: { data: TimesheetDto; draft: string | null; canOpenClocks: boolean; branchId: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<TimesheetFlag | null>(null);
  const all = openRows([...data.open, ...data.notices]);
  if (all.length === 0 && !draft) return null;
  const kinds = [...new Set(all.map((o) => o.flag))];
  const kind = picked !== null && kinds.includes(picked) ? picked : null;
  const rows = kind === null ? all : all.filter((o) => o.flag === kind);

  const list = (items: TimesheetOpenDto[]) => (
    <ul>
      {items.map((o) => {
        const text = `${o.fullName}, ${o.date ? formatDayShort(o.date) : "ayın geneli"}: ${reviewText(o)}`;
        const note = o.flag === TimesheetFlag.Disputed ? data.people.find((p) => p.userId === o.userId)?.approval.note : null;
        return (
          <li key={`${o.userId}|${o.date}|${o.flag}|${o.checkIn}`}>
            {canOpenClocks && o.branchId ? (
              <Link {...recordLink(o, data, branchId, router)} className="inline-block py-2.5 underline underline-offset-4 desk:py-0.5">{text}</Link>
            ) : o.branchId || o.flag === TimesheetFlag.Disputed ? text : `${text}, başka şubede`}
            {note && <span className="block text-muted wrap-anywhere">{note}</span>}
          </li>
        );
      })}
    </ul>
  );
  const body = all.length > 0 && (
    <>
      {kinds.length > 1 && (
        <div className="my-2 flex flex-wrap gap-2">
          {kinds.map((k) => (
            <Button key={k} type="button" size="sm" variant={kind === k ? "primary" : "secondary"} aria-pressed={kind === k} onClick={() => setPicked(kind === k ? null : k)}>
              {KIND_LABEL[k]} <span className="tabular-nums">{all.filter((o) => o.flag === k).length}</span>
            </Button>
          ))}
        </div>
      )}
      {list(rows.slice(0, 5))}
      {rows.length > 5 && (
        <details>
          <summary className="flex min-h-10 cursor-pointer items-center font-medium desk:min-h-6">{rows.length - 5} kayıt daha</summary>
          {list(rows.slice(5))}
        </details>
      )}
    </>
  );

  return draft ? (
    <Alert tone="warning" title={all.length > 0 ? "İnceleme bekleyenler" : undefined}>
      <p>{draft}. Çıktılar taslak yazılır.</p>
      {body}
    </Alert>
  ) : (
    <Card>
      <CardHeader title="İnceleme bekleyenler" />
      <CardBody className="text-[13px] text-ink">{body}</CardBody>
    </Card>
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
