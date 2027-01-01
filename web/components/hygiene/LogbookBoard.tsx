"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Printer, Thermometer } from "lucide-react";
import { shiftMonth } from "@/lib/hours";
import type { LogbookDto, LogbookItemDto } from "@/lib/types";
import { formatAmount, limitLabel } from "@/lib/checklist";
import { formatDate, formatDayShort, formatInstantTime, formatMonthYear, formatWeekdayShort } from "@/lib/date";
import { columnChunks, logNotes, logTables, type LogTable } from "@/lib/logbook";
import {
  Badge, Button, ButtonLink, Card, CardHeader, EmptyState, IconButton, PageHeader, PeriodLabel, PeriodNav, StatCard, StatGroup, Table, TBody, TD, TH, THead, TR,
} from "@/components/ui";

// Hijyen defteri. Aynı sayfa hem ekranda okunur hem kâğıda basılır; menü ve düğmeler baskıda gizlenir.
export default function LogbookBoard({
  book,
  month,
  today,
  hasList,
  canEdit,
}: {
  book: LogbookDto;
  month: string; // "2026-12"
  today: string;
  hasList: boolean;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startMonth] = useTransition();
  const tables = logTables(book.runs);
  const notes = logNotes(book.runs);
  const out = notes.filter((n) => n.reading);
  const missingNotes = out.filter((n) => !n.note).length;
  const measured = book.runs.reduce((n, r) => n + r.items.reduce((k, i) => k + i.readings.length, 0), 0);
  // Bugünün listesi hâlâ sürüyor olabilir, eksik sayılmaz.
  const unfinished = book.runs.filter((r) => !r.completedAt && r.day < today).length;
  const title = formatMonthYear(`${month}-01`);
  const openMonth = (next: string) => startMonth(() => router.replace(`/hygiene?month=${next}`));

  return (
    <div aria-busy={pending}>
      <div className="print:hidden">
        <PageHeader
          title="Hijyen Defteri"
          description="Sıcaklık ölçümleri ve temizlik kontrolleri burada birikir. Denetim için ayı seçip yazdır."
          actions={
            <>
              {/* Cetveldeki oklarla aynı: tarayıcının ay kutusu Safari ve Firefox'ta çalışmıyor. */}
              <PeriodNav label="Ay">
                <IconButton type="button" label="Önceki ay" onClick={() => openMonth(shiftMonth(month, -1))}>
                  <ChevronLeft />
                </IconButton>
                <PeriodLabel>{title}</PeriodLabel>
                <IconButton type="button" label="Sonraki ay" disabled={month >= today.slice(0, 7)} onClick={() => openMonth(shiftMonth(month, 1))}>
                  <ChevronRight />
                </IconButton>
              </PeriodNav>
              <Button type="button" leftIcon={<Printer />} disabled={book.runs.length === 0} onClick={() => window.print()}>
                Yazdır
              </Button>
            </>
          }
        />
      </div>

      <div className="mb-4 hidden print:block">
        <h1 className="text-title text-ink">Sıcaklık ve hijyen kayıtları</h1>
        <p className="mt-1 text-sm text-ink">
          {book.businessName} · {book.branchName} · {title}
        </p>
        {book.branchAddress && <p className="text-xs text-muted">{book.branchAddress}</p>}
        <p className="text-xs text-muted">Döküm tarihi: {formatDate(today)}</p>
      </div>

      {book.runs.length === 0 ? (
        <EmptyState
          bordered
          icon={<Thermometer />}
          title={hasList ? `${title} için kayıt yok` : "Deftere yazılan liste yok"}
          description={
            hasList
              ? "Liste açılıp doldurulunca ölçümler burada görünür."
              : "Kontrol listelerinde hazır sıcaklık listesini seç ya da bir listede “Hijyen defterine yaz” kutusunu aç."
          }
          action={canEdit && !hasList ? <ButtonLink href="/checklists">Kontrol listelerine git</ButtonLink> : undefined}
        />
      ) : (
        <div className="space-y-6">
          <StatGroup className="grid-cols-2 sm:grid-cols-3 print:hidden">
            <StatCard label="Ölçüm" value={measured} hint={title} className="max-sm:col-span-2" />
            <StatCard
              label="Sınır dışı"
              value={out.length}
              hint={missingNotes > 0 ? `${missingNotes} ölçümün notu eksik` : "Notu eksik ölçüm yok"}
              attention={missingNotes > 0}
            />
            <StatCard label="Eksik kalan liste" value={unfinished} hint="Bugün hariç" attention={unfinished > 0} />
          </StatGroup>

          {tables.map((t) => (
            <LogTableCard key={t.id} table={t} />
          ))}

          {notes.length > 0 && (
            <Card className="overflow-hidden print:break-inside-avoid print:shadow-none">
              <CardHeader title="Sınır dışı ölçümler ve yapılamayanlar" divider />
              <ul className="divide-y divide-line">
                {notes.map((n) => (
                  <li key={n.key} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-sm print:py-1.5 print:text-xs">
                    <span className="w-14 shrink-0 tabular-nums text-muted">{formatDayShort(n.day)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-ink">
                        {n.item}
                        {n.reading ? `, ${formatAmount(n.reading.value, n.unit)}` : ", yapılamadı"}
                      </span>
                      <span className={`block text-[13px] print:text-xs ${n.note ? "text-ink-soft" : "text-warning-ink"}`}>
                        {n.note ?? "Ne yapıldığı yazılmamış"}
                      </span>
                    </span>
                    <span className="text-xs tabular-nums text-muted">
                      {[n.by, n.at && formatInstantTime(n.at)].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <p className="text-xs text-muted">
            Tabloda olmayan günlerde liste açılmamıştır. Ölçümler silinemez; aynı güne yazılan bütün değerler sırayla görünür.
          </p>
          <div className="hidden gap-16 pt-8 text-xs text-ink print:flex">
            <span>Kontrol eden: ______________________</span>
            <span>İmza: ______________________</span>
          </div>
        </div>
      )}
    </div>
  );
}

function LogTableCard({ table }: { table: LogTable }) {
  const chunks = columnChunks(table.columns);
  const hasOthers = table.rows.some((r) => r.others.total > 0 || r.others.photos > 0);
  // Telefonda "Boş: ..." metni dar sütunda satırı ekran boyu uzatıyordu.
  const hasMissing = table.rows.some((r) => r.others.missing.length > 0);
  return (
    <Card className="overflow-hidden print:shadow-none">
      <CardHeader title={table.name} divider />
      {chunks.map((chunk, n) => {
        const last = n === chunks.length - 1;
        return (
          <Table key={chunk.from} className="print:text-[11px]">
            <THead className={n > 0 ? "border-t" : undefined}>
              <TR className="hover:bg-transparent">
                <TH>Gün</TH>
                {chunk.columns.map((c) => (
                  <TH key={c.key} className="min-w-28 whitespace-normal! py-2 align-bottom print:min-w-0 print:px-2">
                    {c.text}
                    {c.unit && ` (${c.unit})`}
                    {limitLabel(c.min, c.max, null) && (
                      <span className="block font-normal tabular-nums">{limitLabel(c.min, c.max, null)}</span>
                    )}
                  </TH>
                ))}
                {last && hasOthers && <TH className={hasMissing ? "max-sm:min-w-64 print:min-w-0 print:px-2" : "print:px-2"}>{table.columns.length > 0 ? "Diğer işler" : "İşler"}</TH>}
                {last && <TH>Kim</TH>}
              </TR>
            </THead>
            <TBody>
              {table.rows.map((r) => (
                <TR key={r.runId} className="print:break-inside-avoid">
                  <TD className="whitespace-nowrap tabular-nums text-ink print:py-1">
                    {formatDayShort(r.day)} <span className="text-muted">{formatWeekdayShort(r.day)}</span>
                  </TD>
                  {chunk.columns.map((c, i) => (
                    <TD key={c.key} className="tabular-nums print:px-2 print:py-1">
                      <Reading item={r.cells[chunk.from + i]} />
                    </TD>
                  ))}
                  {last && hasOthers && (
                    <TD className="print:px-2 print:py-1">
                      <Others others={r.others} />
                    </TD>
                  )}
                  {last && (
                    <TD className="text-[13px] text-ink-soft print:py-1 print:text-[11px]">
                      {r.people.join(", ") || <span className="text-muted">Dolduran yok</span>}
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        );
      })}
    </Card>
  );
}

function Reading({ item }: { item: LogbookItemDto | null }) {
  if (!item) return null; // o gün listede bu ölçüm yoktu
  return (
    <>
      {item.readings.map((r) => (
        <span key={r.at} className="flex flex-wrap items-baseline gap-x-1.5">
          <span className={r.isOut ? "font-semibold text-danger-ink" : "font-medium text-ink"}>{formatAmount(r.value, null)}</span>
          <span className="text-xs text-muted print:text-[11px]">
            {formatInstantTime(r.at)}
            {r.isOut && " · sınır dışı"}
          </span>
        </span>
      ))}
      {item.isSkipped && <Badge tone="warning">Yapılamadı</Badge>}
      {!item.isSkipped && item.readings.length === 0 && <span className="text-muted">Boş</span>}
    </>
  );
}

function Others({ others }: { others: LogTable["rows"][number]["others"] }) {
  return (
    <>
      {others.total > 0 && (
        <span className="tabular-nums text-ink">
          {others.done}/{others.total} yapıldı
        </span>
      )}
      {others.photos > 0 && <span className="block text-xs tabular-nums text-muted">{others.photos} fotoğraf</span>}
      {others.missing.length > 0 && <span className="block text-xs text-muted">Boş: {others.missing.join(", ")}</span>}
    </>
  );
}
