import { formatDayShort, formatMonthYear } from "@/lib/date";
import { formatDuration, formatMoney, formatNumber } from "@/lib/format";
import { shiftMonth } from "@/lib/hours";
import { itemsNet } from "@/lib/pay";
import type { dayRows, Slip } from "@/lib/payroll";
import { PAY_KIND } from "@/lib/status";
import { PayKind, type StaffDto, type TimesheetPersonDto } from "@/lib/types";

const TAX = ["Gelir vergisi", "Damga vergisi", "SGK işçi payı", "İşsizlik sigortası işçi payı", "Net ödenen"];

// "2026-12-01" → "01.12.2026"
const dotted = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");

const lastDay = (month: string) => {
  const d = new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
};

// Sütunda virgüller alt alta dursun: 8,5 değil 8,50.
const hours2 = (n: number) => n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Blank = () => <span className="blank" />;

/** Kâğıttaki aylık hesap pusulası (A4 dikey). Stiller globals.css → .ui-slip. Para hesabı yapmaz. */
export default function SlipDocument({
  staff,
  slip,
  timesheet,
  days,
  month,
  businessName,
  payDay,
  method,
  withDays,
  withTax,
}: {
  staff: StaffDto;
  slip: Slip;
  timesheet: TimesheetPersonDto | null;
  days: ReturnType<typeof dayRows> | null;
  month: string; // yyyy-MM
  businessName: string;
  payDay: string;
  method: string;
  withDays: boolean;
  withTax: boolean;
}) {
  const info: [string, React.ReactNode][] = [
    ["Ad soyad", slip.name],
    ["Görev", timesheet?.positionName ?? staff.positionName],
    ["Şube", timesheet?.branchNames.join(", ")],
    ["Sicil no", timesheet?.payrollCode],
    ["İşe giriş", timesheet?.employmentStartDate && dotted(timesheet.employmentStartDate)],
    ["İşten çıkış", timesheet?.employmentEndDate && dotted(timesheet.employmentEndDate)],
    ["Dönem", `${dotted(`${month}-01`)} - ${dotted(lastDay(month))}`],
    ["Ödeme günü", payDay ? dotted(payDay) : <Blank key="d" />],
    ["Ödeme şekli", method || <Blank key="m" />],
    ["Saat ücreti", slip.rate === null ? null : formatMoney(slip.rate)],
  ];
  const summary: [string, number | null][] = timesheet
    ? [
        ["Çalışılan gün", timesheet.workedDays],
        ["Toplam saat", timesheet.totalHours],
        ["Normal", timesheet.normalHours],
        ["Fazla mesai", timesheet.overtimeHours],
        ["Resmî tatilde çalışılan gün", timesheet.holidayDays],
        ["Yıllık izin", timesheet.annualLeaveDays],
        ["Rapor", timesheet.sickDays],
        ["Ücretsiz izin", timesheet.unpaidDays],
        ["Mazeret", timesheet.excuseDays],
        ...(timesheet.awayDays > 0 ? [["İzinli", timesheet.awayDays] as [string, number]] : []),
        ["Gelmediği gün", timesheet.absentDays],
      ]
    : [];
  const byDay = [...slip.items].sort((a, b) => a.givenOn.localeCompare(b.givenOn));
  const bonuses = byDay.filter((i) => i.kind === PayKind.Bonus);
  const cuts = byDay.filter((i) => i.kind !== PayKind.Bonus);
  const net = itemsNet(slip.items);
  const money = (n: number | null) => (n === null ? "—" : formatMoney(n));
  const itemRow = (i: Slip["items"][number]) => (
    <tr key={i.id}>
      <td colSpan={3}>
        {i.title ?? PAY_KIND[i.kind]}
        <small>
          {formatDayShort(i.givenOn)}
          {i.partCount > 1 && `, ${i.partNo}/${i.partCount} taksit`}
          {i.note && `, ${i.note}`}
        </small>
      </td>
      <td className="num">{`${i.kind === PayKind.Bonus ? "+" : "−"}${formatMoney(i.amount)}`}</td>
    </tr>
  );

  return (
    <article className="ui-slip">
      <header>
        <div>
          <h2>Aylık hesap pusulası</h2>
          {businessName && <p>{businessName}</p>}
        </div>
        <div className="period">
          <p>{formatMonthYear(`${month}-01`)}</p>
          {!slip.locked && <p>Taslak, ay kapanmadı</p>}
        </div>
      </header>

      <dl className="info">
        {info.filter(([, value]) => value).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {summary.length > 0 && (
        <dl className="summary">
          {summary.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value === null ? "" : formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
      )}

      <table className="money">
        <thead>
          <tr>
            <th>Kalem</th>
            <th className="num">Saat</th>
            <th className="num">Birim ücret</th>
            <th className="num">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {slip.lines.map((l) => (
            <tr key={l.label}>
              <td>{l.label}</td>
              <td className="num">{l.hours == null ? "" : formatNumber(l.hours)}</td>
              <td className="num">{l.rate == null ? "" : formatMoney(l.rate)}</td>
              <td className="num">{money(l.amount)}</td>
            </tr>
          ))}
          <tr className="sum">
            <td colSpan={3}>Toplam kazanç</td>
            <td className="num">{money(slip.gross)}</td>
          </tr>
          {bonuses.map(itemRow)}
          {bonuses.length > 1 && (
            <tr className="sum">
              <td colSpan={3}>Ek ödeme toplamı</td>
              <td className="num">+{formatMoney(net.plus)}</td>
            </tr>
          )}
          {cuts.map(itemRow)}
          {cuts.length > 1 && (
            <tr className="sum">
              <td colSpan={3}>Kesinti toplamı</td>
              <td className="num">−{formatMoney(net.minus)}</td>
            </tr>
          )}
          <tr className="due">
            <td colSpan={3}>Ödenecek</td>
            <td className="num">{money(slip.payable)}</td>
          </tr>
          {withTax &&
            TAX.map((label) => (
              <tr key={label} className="fill">
                <td colSpan={3}>{label}</td>
                <td className="num"><Blank /></td>
              </tr>
            ))}
        </tbody>
      </table>

      {withDays && days && (
        <table className="days">
          <thead>
            <tr>
              <th>Tarih</th>
              <th className="num">Giriş</th>
              <th className="num">Çıkış</th>
              <th className="num">Mola</th>
              <th className="num">Çalışılan (saat)</th>
              <th>Açıklama</th>
            </tr>
          </thead>
          <tbody>
            {days.rows.map((r) => (
              <tr key={r.date}>
                <td>{r.label}</td>
                <td className="num">{r.in}</td>
                <td className="num">{r.out}</td>
                <td className="num">{r.breakMinutes > 0 ? formatDuration(r.breakMinutes) : ""}</td>
                <td className="num">{r.hours > 0 ? hours2(r.hours) : ""}</td>
                <td>{r.note}</td>
              </tr>
            ))}
            <tr className="sum">
              <td colSpan={3}>Toplam</td>
              <td className="num">{days.breakMinutes > 0 ? formatDuration(days.breakMinutes) : ""}</td>
              <td className="num">{hours2(days.hours)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      )}

      <p className="small">
        Günlük saatlerden mola düşülmüştür. Fazla mesai haftalık hesaplanır.
        {slip.paidLeaveDays > 0 && ` ${formatNumber(slip.paidLeaveDays)} gün yıllık izin ücreti bu hesaba dahil değildir.`} Vergi ve SGK
        hesaba katılmadı; resmî bordronun yerini tutmaz.
      </p>

      <div className="sign">
        <p>Bu belgenin bir örneğini aldım.</p>
        <div>
          <p>İşveren (ad, imza, kaşe)</p>
          <p>Çalışan (ad, tarih, imza)</p>
        </div>
      </div>
    </article>
  );
}
