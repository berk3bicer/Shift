"use client";

import type { OvertimeSummaryDto } from "@/lib/types";
import { ChartColumn } from "lucide-react";
import { formatDayRange, formatMonthYear } from "@/lib/date";
import { formatHours } from "@/lib/format";
import {
  Alert,
  Avatar,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  StatCard,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/ui";

export default function OvertimeSummaryBoard({
  summaries,
  periodStart,
  periodEnd,
}: {
  summaries: OvertimeSummaryDto[];
  periodStart: string;
  periodEnd: string;
}) {
  const periodLabel = formatDayRange(periodStart, periodEnd);
  const periodTitle = formatMonthYear(periodStart);
  const totalNormal = summaries.reduce((acc, curr) => acc + curr.normalHours, 0);
  const totalOvertime = summaries.reduce((acc, curr) => acc + curr.overtimeHours, 0);
  const totalAll = summaries.reduce((acc, curr) => acc + curr.totalHours, 0);

  return (
    <>
      <PageHeader title="Raporlar" description="Fazla mesai özeti." />

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Normal çalışma" value={formatHours(totalNormal)} hint={periodTitle} />
          <StatCard label="Fazla mesai" value={formatHours(totalOvertime)} hint={periodTitle} attention={totalOvertime > 0} />
          <StatCard label="Genel toplam" value={formatHours(totalAll)} hint={periodTitle} />
        </div>

        <Alert tone="info">
          Fazla mesai haftalık 45 saat eşiğine göre hesaplanır. Her hafta kendi içinde değerlendirilir, aylık toplamdan çıkarım yapılmaz.
        </Alert>

        <Card className="overflow-hidden">
          <CardHeader title={`Personel mesai raporu · ${periodTitle}`} divider />
          {summaries.length === 0 ? (
            <EmptyState icon={<ChartColumn />} title="Kayıt yok" description="Bu döneme ait mesai kaydı bulunamadı." />
          ) : (
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Personel</TH>
                  <TH>Dönem</TH>
                  <TH align="right">Normal</TH>
                  <TH align="right">Fazla mesai</TH>
                  <TH align="right">Toplam</TH>
                </TR>
              </THead>
              <TBody>
                {summaries.map((s) => (
                  <TR key={s.userId}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={s.userFullName} />
                        <span className="font-medium text-ink">{s.userFullName}</span>
                      </div>
                    </TD>
                    <TD className="text-muted">{periodLabel}</TD>
                    <TD align="right" className="text-ink-soft">{formatHours(s.normalHours)}</TD>
                    <TD align="right" className="text-ink-soft">
                      {s.overtimeHours > 0 ? formatHours(s.overtimeHours) : <span className="text-faint">—</span>}
                    </TD>
                    <TD align="right" className="font-medium text-ink">{formatHours(s.totalHours)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
