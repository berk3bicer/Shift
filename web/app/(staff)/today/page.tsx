import { cookies } from "next/headers";
import { ArrowLeftRight, CalendarX2, ChevronRight, ClipboardCheck, Clock, FileCheck, HandCoins, GraduationCap, HeartHandshake, Hourglass, Megaphone, NotebookPen, Repeat } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getClockRule, getMe, getMyChecklists, getMyDocuments, getMyCoverOffers, getMyHours, getMyTips, getMyPulse, getMyShifts, getMyTimeClocks, getMyTimeOffRequests, getShiftNotes } from "@/lib/api-server";
import { addDaysIso, formatDayLong, formatDayShort, formatTime, greeting, nowWallClock, todayIso, thisMondayIso } from "@/lib/date";
import { isLate } from "@/lib/checklist";
import { weekAxis } from "@/lib/day-board";
import { myWeeks } from "@/lib/my-weeks";
import { workingBranch } from "@/lib/staff-branch";
import { shiftMonth } from "@/lib/hours";
import { monthName } from "@/lib/pay";
import { TimesheetState } from "@/lib/types";
import { positionTone } from "@/lib/position-color";
import { PULSE_SKIP_COOKIE } from "@/lib/pulse";
import PulseCard from "@/components/pulse/PulseCard";
import { Badge, ButtonLink, Card, CardBody, CardHeader } from "@/components/ui";
import StaffCover from "@/components/staff/StaffCover";
import MyWeekCard from "@/components/staff/MyWeekCard";
import TodayShift from "@/components/staff/TodayShift";
import { BreakLeft } from "@/components/staff/BreakCountdown";
import { clockState, currentBreak } from "@/lib/clock-state";
import StaffHandover from "@/components/staff/StaffHandover";
import InstallCard from "@/components/shell/InstallCard";
import PushCard from "@/components/shell/PushCard";

export const metadata = { title: "Bugün | Shiftle" };

// Personel ana ekranı: selamlama + bugünün vardiyası + hızlı erişim.
// Pencere: bu haftanın Pazartesi'sinden +4 hafta (Vardiyalarım ile aynı).
const QUICK: { href: string; title: string; icon: ReactNode }[] = [
  { href: "/today/hours", title: "Saatlerim", icon: <Hourglass /> },
  { href: "/today/pool", title: "Vardiya havuzu", icon: <Repeat /> },
  { href: "/today/trades", title: "Vardiya takası", icon: <ArrowLeftRight /> },
  { href: "/today/availability", title: "Müsaitliğim", icon: <CalendarX2 /> },
  { href: "/today/checklists", title: "Kontrol listeleri", icon: <ClipboardCheck /> },
  { href: "/today/notes", title: "Vardiya defteri", icon: <NotebookPen /> },
  { href: "/today/announcements", title: "Duyurular", icon: <Megaphone /> },
  { href: "/today/training", title: "İş kartları", icon: <GraduationCap /> },
  { href: "/today/thanks", title: "Teşekkürler", icon: <HeartHandshake /> },
];

// Yalnız işletme belge takibi yapıyorsa görünür.
const DOCUMENTS = { href: "/today/documents", title: "Belgelerim", icon: <FileCheck /> };

// Yalnız bir bahşiş payı varsa görünür.
const TIPS = { href: "/today/tips", title: "Bahşişim", icon: <HandCoins /> };

export default async function StaffTodayPage() {
  const weekStart = thisMondayIso();
  const today = todayIso();
  const previous = shiftMonth(today.slice(0, 7), -1);
  const rangeStart = `${weekStart}T00:00:00.000Z`;
  const rangeEnd = `${addDaysIso(weekStart, 28)}T00:00:00.000Z`;
  const [me, shifts, offers, checklists, pulse, documents, tips, clocks, timeOff, jar, lastHours, rule] = await Promise.all([
    getMe(),
    getMyShifts(rangeStart, rangeEnd),
    getMyCoverOffers().catch(() => []),
    getMyChecklists().catch(() => []),
    getMyPulse().catch(() => null),
    getMyDocuments().catch(() => []),
    getMyTips().catch(() => []),
    getMyTimeClocks(today, today, true).catch(() => []), // açık kayıt eskiyse de gelir
    getMyTimeOffRequests().catch(() => []),
    cookies(),
    getMyHours(previous).catch(() => null),
    getClockRule().catch(() => null),
  ]);

  const now = nowWallClock();
  const branch = workingBranch(me, shifts, now);
  const unread = branch
    ? (await getShiftNotes(branch.id, addDaysIso(today, -1), today).catch(() => [])).filter((n) => !n.readByMe)
    : [];
  const sorted = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  // Bölünmüş günde bitmemiş olan, hepsi bittiyse sonuncusu.
  const todays = sorted.filter((s) => s.startTime.slice(0, 10) === today);
  const todayShift = todays.find((s) => s.endTime.slice(0, 16) > now) ?? todays.at(-1) ?? null;
  const nextShift = sorted.find((s) => s.startTime.slice(0, 10) > today) ?? null;
  const inside = clocks.find((c) => c.checkOutTime === null) ?? null;
  const rest = clockState(inside) === "break" ? currentBreak(inside) : null;
  const resting = rest && rule ? <BreakLeft rest={rest} serverNow={rule.serverNow} /> : undefined;
  const week = myWeeks(shifts, timeOff, weekStart)[0];
  const firstName = me.name?.trim().split(/\s+/)[0] ?? "";

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-display text-ink">
          {greeting()}
          {firstName && `, ${firstName}`}
        </h1>
        <p className="mt-1 text-sm text-muted">{formatDayLong(today)}</p>
      </header>

      {/* Telefonda alt alta, panelde iki sütun: solda bugünün işi, sağda hafta ve listeler. */}
      <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-2 panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
        <div className="space-y-6">
          <InstallCard />
          <PushCard />

          {lastHours?.approval.state === TimesheetState.Waiting && (
            <Link href="/today/hours" className="flex min-h-12 items-center gap-3 rounded-xl border border-warning/20 bg-warning-soft px-4 py-3 text-sm font-medium text-warning-ink">
              <span className="min-w-0 flex-1">{monthName(previous, "")} saatlerin onayını bekliyor</span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            </Link>
          )}

          <StaffCover offers={offers} now={now} />

          {todayShift ? (
            <TodayShift key={todayShift.id} shift={todayShift} checkedInAt={inside?.checkInTime ?? null} resting={resting} initialNow={now} />
          ) : (
            <Card>
              <CardBody className="space-y-4">
                <div>
                  <p className="text-lg font-semibold text-ink">Bugün vardiyan yok</p>
                  {resting ? <p className="mt-2 text-sm text-ink">{resting}</p> : inside && <Badge tone="success" dot className="mt-2">İçeridesin, giriş {formatTime(inside.checkInTime)}</Badge>}
                </div>
                <ButtonLink href="/today/clock" variant="secondary" size="lg" fullWidth leftIcon={<Clock />}>
                  Giriş / çıkış yap
                </ButtonLink>
              </CardBody>
            </Card>
          )}

          {nextShift && (
            <Link href={`/today/shifts/${nextShift.id}`} className="group -mt-3! flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-card transition-colors active:bg-subtle">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(nextShift.positionColor) }} />
              <span className="min-w-0 flex-1 text-sm text-muted">
                Sıradaki
                <span className="ml-2 font-medium tabular-nums text-ink">
                  {nextShift.startTime.slice(0, 10) === addDaysIso(today, 1) ? "Yarın" : formatDayShort(nextShift.startTime)}, {formatTime(nextShift.startTime)}–{formatTime(nextShift.endTime)}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
            </Link>
          )}

          {pulse && pulse.score === null && jar.get(PULSE_SKIP_COOKIE)?.value !== pulse.timeClockId && (
            <PulseCard key={pulse.timeClockId} pulse={pulse} />
          )}

          {branch && <StaffHandover notes={unread} branchId={branch.id} userId={me.userId} />}

        </div>
        <div className="space-y-6">
          <div className="hidden panel:block">
            <MyWeekCard week={week} axis={weekAxis(week.days.flatMap((d) => d.shifts))} title="Bu hafta" today={today} now={now} />
        </div>
          {checklists.length > 0 && (
            <Card>
              <CardHeader divider title="Sana düşen listeler" />
              <ul className="divide-y divide-line">
                {checklists.map((c) => (
                  <li key={c.runId}>
                    <Link href="/today/checklists" className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-subtle">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{c.name}</span>
                        <span className="block text-[13px] tabular-nums text-muted">
                          {c.done}/{c.total} madde · Bitirme saati {formatTime(c.dueAt)}
                        </span>
                      </span>
                      {isLate({ completedAt: null, dueAt: c.dueAt }, now) && <Badge tone="warning">Saati geçti</Badge>}
                      <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Alt çubukta olmayan yerler; panelde hepsi yan menüde. */}
          <ul className="panel:hidden grid grid-cols-3 gap-2">
            {[...QUICK, ...(tips.length > 0 ? [TIPS] : []), ...(documents.length > 0 ? [DOCUMENTS] : [])].map((q) => (
              <li key={q.href}>
                <Link
                  href={q.href}
                  className="flex h-full min-h-24 flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-3 shadow-card transition-[scale,background-color] duration-150 hover:bg-subtle active:scale-[0.97] motion-reduce:active:scale-100"
                >
                  <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-lg bg-accent-soft text-accent-ink [&_svg]:size-[18px] [&_svg]:stroke-[1.75]">{q.icon}</span>
                  <span className="text-[13px] font-medium leading-4 text-ink">{q.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
