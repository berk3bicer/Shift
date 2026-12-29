import { ChevronDown, ChevronLeft, ChevronRight, Hourglass } from "lucide-react";
import { getMe, getMyHours, getMyPayItems, getMyTimeClocks } from "@/lib/api-server";
import { lateLeaveText } from "@/lib/clock-source";
import { addDaysIso, formatDayRange, formatDayShort, formatMonthYear, formatTime, formatWeekdayShort, todayIso } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { pickMonth, shiftMonth, weeksWithDays } from "@/lib/hours";
import { slipLines } from "@/lib/pay";
import { TimesheetState } from "@/lib/types";
import PaySlip from "@/components/pay/PaySlip";
import TimesheetConfirm from "@/components/staff/TimesheetConfirm";
import AdvanceRequest from "@/components/staff/AdvanceRequest";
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
  // Onaya gönderilen ay çoğu zaman biten aydır: içinde bulunulan aya bakarken de sorulur.
  const previous = shiftMonth(thisMonth, -1);
  // Pilot sürümünde kazanç ve avans yoktur: yalnız saatler.
  const pilot = (await getMe()).pilot === true;
  const [hours, records, money, lastHours] = await Promise.all([
    getMyHours(month),
    getMyTimeClocks(`${month}-01`, lastDay),
    pilot ? null : getMyPayItems().catch(() => null),
    month === previous ? null : getMyHours(previous).catch(() => null),
  ]);
  const asked = [
    { month, data: hours },
    ...(lastHours ? [{ month: previous, data: lastHours }] : []),
  ].filter((a) => a.data.approval.state === TimesheetState.Waiting && a.data.approval.id);

  const weeks = weeksWithDays(hours.weeks, records);
  const isOpen = records.some((r) => !r.checkOutTime);
  const { pay } = hours;
  const slip = slipLines(
    {
      normalHours: hours.normalHours,
      overtimeHours: hours.overtimeHours,
      rate: pay?.hourlyRate ?? null,
      multiplier: pay?.overtimeMultiplier ?? null,
    },
    pay,
  );

  return (
    <div className="space-y-5">
      <PageHeader keepDescription title="Saatlerim" description="Çalıştığın saatler giriş ve çıkışlarından hesaplanır." />

      {asked.map((a) => (
        <TimesheetConfirm key={a.data.approval.id} approvalId={a.data.approval.id!} month={a.month} totalHours={a.data.totalHours} days={a.data.days} shownBelow={a.month === month} />
      ))}

      <nav aria-label="Ay seç" className="flex items-center justify-between panel:justify-start panel:gap-3">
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
      {!pilot && !money && <Alert tone="danger">Avans bilgisi alınamadı. Sayfayı yenile.</Alert>}
      {money && <AdvanceRequest allowed={money.allowRequests} pending={money.pending} />}

      {weeks.length === 0 && hours.items.length === 0 && hours.paidLeaveDays === 0 ? (
        <EmptyState bordered icon={<Hourglass />} title="Bu ay kaydın yok" description="Giriş ve çıkış yaptıkça saatlerin burada toplanır." />
      ) : (
        <div className="space-y-5 panel:lg:grid panel:lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
          <Card>
            <div className="border-b border-line px-4 py-4">
              <p className="text-[13px] text-muted">Toplam saat</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{asTime(hours.totalHours)}</p>
              {hours.overtimeHours > 0 && <p className="mt-1 text-[13px] text-muted">{asTime(hours.overtimeHours)} fazla mesai</p>}
            </div>
            {!pilot && <div className="px-4 py-3.5">
              <PaySlip
                viewer="staff"
                money={pay !== null}
                lines={slip}
                gross={pay?.total ?? null}
                items={hours.items}
                payable={hours.payable}
                paidLeaveDays={hours.paidLeaveDays}
                note={
                  !hours.payVisible
                    ? undefined
                    : !pay
                      ? "Saat ücretin girilmediği için kazancın hesaplanamadı. İşletme sahibine sorabilirsin."
                      : hours.isClosed
                        ? "Bu ay kapandı. Vergi ve SGK hesaba katılmadı."
                        : "Ay kapanana kadar değişebilir. Vergi ve SGK hesaba katılmadı."
                }
              />
            </div>}
          </Card>

          <Card>
            <CardHeader divider title="Hafta hafta" />
            <div className="divide-y divide-line">
              {weeks.length === 0 && <p className="px-5 py-4 text-sm text-muted">Bu ay giriş çıkış kaydın yok.</p>}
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

          <p className="text-[13px] text-muted panel:lg:col-span-full">Bir gün eksik ya da yanlışsa yöneticine söyle, kaydı o düzeltir.</p>
        </div>
      )}
    </div>
  );
}
