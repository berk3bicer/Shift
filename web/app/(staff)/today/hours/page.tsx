import { ChevronDown, ChevronLeft, ChevronRight, Hourglass } from "lucide-react";
import { getMyHours, getMyTimeClocks } from "@/lib/api-server";
import { lateLeaveText } from "@/lib/clock-source";
import { addDaysIso, formatDayRange, formatDayShort, formatMonthYear, formatTime, formatWeekdayShort, todayIso } from "@/lib/date";
import { formatDuration, formatMoney } from "@/lib/format";
import { payLines, pickMonth, shiftMonth, weeksWithDays } from "@/lib/hours";
import { Alert, Badge, ButtonLink, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Saatlerim | Shiftle" };

// Günlük kayıtlarla aynı dilde: "8,48 sa" değil "8 sa 29 dk".
const asTime = (h: number) => formatDuration(Math.round(h * 60));

// Personelin kendi ayı. Rakamlar bordronun hesabından gelir; burada hesap yapılmaz.
export default async function StaffHoursPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const month = pickMonth((await searchParams).month, today);
  const lastDay = addDaysIso(`${shiftMonth(month, 1)}-01`, -1);
  const [hours, records] = await Promise.all([getMyHours(month), getMyTimeClocks(`${month}-01`, lastDay)]);

  const weeks = weeksWithDays(hours.weeks, records);
  const isOpen = records.some((r) => !r.checkOutTime);
  const { pay } = hours;

  return (
    <div className="space-y-5">
      <PageHeader keepDescription title="Saatlerim" description="Çalıştığın saatler giriş ve çıkışlarından hesaplanır." />

      <nav aria-label="Ay seç" className="flex items-center justify-between">
        {hours.hasEarlier ? (
          <ButtonLink href={`/today/hours?month=${shiftMonth(month, -1)}`} variant="secondary" size="lg" iconOnly aria-label="Önceki ay">
            <ChevronLeft />
          </ButtonLink>
        ) : (
          <span className="size-11" />
        )}
        <h2 className="text-heading text-ink">{formatMonthYear(`${month}-01`)}</h2>
        {month < thisMonth ? (
          <ButtonLink href={`/today/hours?month=${shiftMonth(month, 1)}`} variant="secondary" size="lg" iconOnly aria-label="Sonraki ay">
            <ChevronRight />
          </ButtonLink>
        ) : (
          <span className="size-11" />
        )}
      </nav>

      {isOpen && <Alert tone="info">Süren vardiyan, çıkış yaptığında buraya eklenir.</Alert>}

      {weeks.length === 0 ? (
        <EmptyState bordered icon={<Hourglass />} title="Bu ay kaydın yok" description="Giriş ve çıkış yaptıkça saatlerin burada toplanır." />
      ) : (
        <>
          <Card>
            <dl className={pay ? "grid grid-cols-2 divide-x divide-line" : ""}>
              <div className="px-4 py-4">
                <dt className="text-[13px] text-muted">Toplam saat</dt>
                <dd className="mt-1 whitespace-nowrap text-xl font-semibold tabular-nums text-ink">{asTime(hours.totalHours)}</dd>
                {hours.overtimeHours > 0 && (
                  <dd className="mt-1 text-[13px] text-muted">{asTime(hours.overtimeHours)} fazla mesai</dd>
                )}
              </div>
              {pay && (
                <div className="px-4 py-4">
                  <dt className="text-[13px] text-muted">{hours.isClosed ? "Kazancın" : "Tahmini kazancın"}</dt>
                  <dd className="mt-1 whitespace-nowrap text-xl font-semibold tabular-nums text-ink">{formatMoney(pay.total)}</dd>
                  <dd className="mt-1 text-[13px] text-muted">Saat ücretin {formatMoney(pay.hourlyRate)}</dd>
                </div>
              )}
            </dl>
            {pay && payLines(pay).length > 1 && (
              <dl className="space-y-2 border-t border-line px-4 py-3.5 text-sm">
                {payLines(pay).map((l) => (
                  <div key={l.label} className="flex justify-between gap-3">
                    <dt className="text-muted">{l.label}</dt>
                    <dd className="font-medium tabular-nums text-ink">{formatMoney(l.amount)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {hours.payVisible && (
              <p className="border-t border-line px-4 py-3 text-[13px] text-muted">
                {!pay
                  ? "Saat ücretin girilmediği için kazancın hesaplanamadı. İşletme sahibine sorabilirsin."
                  : hours.isClosed
                    ? "Bu ay kapandı, bordroya bu tutar yazıldı. Vergi, kesinti, avans ve bahşiş hesaba katılmadı."
                    : "Ay kapanana kadar değişebilir. Vergi, kesinti, avans ve bahşiş hesaba katılmadı."}
              </p>
            )}
          </Card>

          <Card>
            <CardHeader divider title="Hafta hafta" />
            <div className="divide-y divide-line">
              {weeks.map((w, i) => (
                <details key={w.weekStart} open={i === 0} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 transition-colors hover:bg-subtle [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{formatDayRange(w.weekStart, addDaysIso(w.weekStart, 6))}</span>
                      {w.overtimeHours > 0 && (
                        <span className="block text-[13px] text-muted">{asTime(w.overtimeHours)} fazla mesai</span>
                      )}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-ink">{asTime(w.totalHours)}</span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <ul className="space-y-3 bg-subtle/60 px-5 py-3.5">
                    {(w.weekStart < `${month}-01` || addDaysIso(w.weekStart, 6) > lastDay) && (
                      <li className="text-[13px] text-muted">
                        Bu hafta iki aya bölünüyor. Burada yalnız bu ayın günleri var, fazla mesai haftanın tamamına bakılarak bulunur.
                      </li>
                    )}
                    {w.days.map((d) => (
                      <li key={d.id} className="flex items-start justify-between gap-3 text-sm">
                        <div>
                          <p className="text-ink">
                            {formatDayShort(d.checkInTime)} {formatWeekdayShort(d.checkInTime)}
                          </p>
                          <p className="text-[13px] tabular-nums text-muted">
                            {formatTime(d.checkInTime)} – {formatTime(d.checkOutTime!)}
                            {d.breakMinutes > 0 && `, ${formatDuration(d.breakMinutes)} mola düşüldü`}
                          </p>
                          {lateLeaveText(d) && <p className="text-[13px] text-muted wrap-anywhere">{lateLeaveText(d)}</p>}
                          {d.corrected && (
                            <Badge tone="neutral" className="mt-1">Yöneticin düzeltti</Badge>
                          )}
                        </div>
                        {d.paidMinutes != null && (
                          <span className="shrink-0 font-medium tabular-nums text-ink-soft">{formatDuration(d.paidMinutes)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </Card>

          <p className="text-[13px] text-muted">Bir gün eksik ya da yanlışsa yöneticine söyle, kaydı o düzeltir.</p>
        </>
      )}
    </div>
  );
}
