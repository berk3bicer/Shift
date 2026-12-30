"use client";

import { useState } from "react";
import { Printer, Wallet } from "lucide-react";
import { formatMonthYear } from "@/lib/date";
import { dayRows, daysDiffer, hasSlip, payrollRows, slipOf } from "@/lib/payroll";
import type { OvertimeRecordDto, OvertimeSummaryDto, PayItemsDto, StaffDto, TimesheetDto } from "@/lib/types";
import { Alert, Button, ButtonLink, Card, Checkbox, EmptyState, Field, Input, PageHeader, Select } from "@/components/ui";
import PrintSheet from "@/components/print/PrintSheet";
import SlipDocument from "./SlipDocument";

export default function PrintSlips({
  staff,
  records,
  summaries,
  month,
  payData,
  businessName,
  sheet,
  person,
  today,
}: {
  staff: StaffDto[];
  records: OvertimeRecordDto[];
  summaries: OvertimeSummaryDto[];
  month: string; // yyyy-MM
  payData: PayItemsDto | null;
  businessName: string;
  sheet: TimesheetDto | null; // puantaj cetveli; alınamadıysa null
  person: string; // "" = herkes
  today: string;
}) {
  const rows = payrollRows({ staff, records, summaries, summaryMonth: month, month, payData });
  const [chosen, setChosen] = useState(() => (rows.some((r) => r.staff.id === person) ? person : ""));
  const [payDay, setPayDay] = useState("");
  const [method, setMethod] = useState("");
  const [withDays, setWithDays] = useState(true);
  const [withTax, setWithTax] = useState(false);

  const picked = chosen ? rows.filter((r) => r.staff.id === chosen) : rows.filter(hasSlip);
  const docs = picked.map((row) => {
    const found = sheet?.people.find((p) => p.userId === row.staff.id) ?? null;
    // Saatlerinin bir kısmı bakanın şubeleri dışındaysa döküm ve özet eksik kalır: kâğıda yazılmaz.
    const partial = found !== null && found.normalHours === null;
    const timesheet = partial ? null : found;
    return { row, slip: slipOf(row), partial, timesheet, days: sheet && timesheet ? dayRows(sheet, timesheet, today) : null };
  });

  const partial = docs.filter((d) => d.partial).map((d) => d.slip.name);
  const noRate = docs.filter((d) => d.slip.gross === null).map((d) => d.slip.name);
  const mismatch = docs.filter((d) => d.days && d.timesheet && daysDiffer(d.days.hours, d.row.figures?.totalHours ?? d.timesheet.totalHours)).map((d) => d.slip.name);
  const monthLabel = formatMonthYear(`${month}-01`);

  const paper = docs.map(({ row, slip, timesheet, days }) => (
    <SlipDocument
      key={slip.userId}
      staff={row.staff}
      slip={slip}
      timesheet={timesheet}
      days={days}
      month={month}
      businessName={businessName}
      payDay={payDay}
      method={method}
      withDays={withDays}
      withTax={withTax}
    />
  ));

  return (
    <>
      <PageHeader
        title="Bordro yazdır"
        description={`${monthLabel} hesap pusulaları.`}
        actions={<ButtonLink href={`/payroll?month=${month}`} variant="secondary">Bordroya dön</ButtonLink>}
      />

      <div className="space-y-6">
        <Card className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Kişi" htmlFor="slip-person">
              <Select id="slip-person" value={chosen} onChange={(e) => setChosen(e.target.value)}>
                <option value="">Herkes</option>
                {rows.map((r) => (
                  <option key={r.staff.id} value={r.staff.id}>{r.staff.fullName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Ödeme günü" htmlFor="slip-payday">
              <Input id="slip-payday" type="date" value={payDay} onChange={(e) => setPayDay(e.target.value)} />
            </Field>
            <Field label="Ödeme şekli" htmlFor="slip-method">
              <Select id="slip-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">Boş bırak</option>
                <option value="Banka">Banka</option>
                <option value="Elden">Elden</option>
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <label className="flex min-h-10 items-center gap-2 text-sm text-ink desk:min-h-8">
              <Checkbox checked={withDays} onChange={(e) => setWithDays(e.target.checked)} />
              Günlük dökümü ekle
            </label>
            <label className="flex min-h-10 items-center gap-2 text-sm text-ink desk:min-h-8">
              <Checkbox checked={withTax} onChange={(e) => setWithTax(e.target.checked)} />
              Vergi ve sigorta için boş satır ekle
            </label>
            <Button type="button" leftIcon={<Printer />} onClick={() => window.print()} disabled={docs.length === 0} className="max-sm:w-full sm:ml-auto">
              Yazdır
            </Button>
          </div>
        </Card>

        {!payData && <Alert tone="danger">Avans ve ek ödemeler alınamadı, açık dönemde ödenecek yazılamıyor. Sayfayı yenile.</Alert>}
        {!sheet && <Alert tone="warning">Puantaj cetveli alınamadı. Kâğıtta yalnız para kısmı var; günlük döküm ve özet yok.</Alert>}
        {partial.length > 0 && <Alert tone="warning">Başka şubede de çalışmış: {partial.join(", ")}. Kâğıtlarında günlük döküm ve özet yok; işletme sahibi yazdırabilir.</Alert>}
        {noRate.length > 0 && <Alert tone="warning">Brütü hesaplanamayanlar: {noRate.join(", ")}. Saat ücreti girilmiş mi kontrol et.</Alert>}
        {mismatch.length > 0 && <Alert tone="warning">Günlerin toplamı ay toplamını tutmuyor: {mismatch.join(", ")}. Yazdırmadan önce kayıtları kontrol et.</Alert>}

        {docs.length === 0 ? (
          <Card>
            <EmptyState icon={<Wallet />} title="Yazdırılacak pusula yok" description="Bu ay kimsenin saati ya da kalemi yok." />
          </Card>
        ) : (
          // Kâğıt ekranda da gerçek genişliğinde durur; telefonda kendi kutusunda yana kayar.
          <div role="region" aria-label="Kâğıt önizlemesi" tabIndex={0} className="max-w-full overflow-x-auto rounded-xl border border-line bg-subtle p-3">
            <div className="mx-auto w-max space-y-3">
              {paper.map((doc) => (
                <div key={doc.key} className="w-[210mm] bg-white px-[12mm] py-[8mm] shadow-xs">{doc}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {docs.length > 0 && <PrintSheet margin="8mm 12mm">{paper}</PrintSheet>}
    </>
  );
}
