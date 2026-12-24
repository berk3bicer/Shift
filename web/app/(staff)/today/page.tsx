import { cookies } from "next/headers";
import { ArrowLeftRight, CalendarPlus, CalendarX2, ChevronRight, ClipboardCheck, Clock, FileCheck, HandCoins, GraduationCap, HeartHandshake, Hourglass, ListChecks, Megaphone, NotebookPen, Repeat } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getMe, getMyChecklists, getMyDocuments, getMyCoverOffers, getMyTips, getMyPulse, getMyShifts, getMyTimeClocks, getShiftNotes } from "@/lib/api-server";
import { addDaysIso, formatDayLong, formatDayShort, formatTime, greeting, nowWallClock, todayIso, thisMondayIso } from "@/lib/date";
import { isLate } from "@/lib/checklist";
import { workingBranch } from "@/lib/staff-branch";
import { SHIFT_STATUS } from "@/lib/status";
import { positionTone } from "@/lib/position-color";
import { PULSE_SKIP_COOKIE } from "@/lib/pulse";
import PulseCard from "@/components/pulse/PulseCard";
import { Badge, ButtonLink, Card, CardBody, CardHeader } from "@/components/ui";
import StaffCover from "@/components/staff/StaffCover";
import StaffHandover from "@/components/staff/StaffHandover";
import InstallCard from "@/components/shell/InstallCard";

export const metadata = { title: "Bugün | Shiftle" };

// Personel ana ekranı: selamlama + bugünün vardiyası + hızlı erişim.
// Pencere: bu haftanın Pazartesi'sinden +4 hafta (Vardiyalarım ile aynı).
const QUICK: { href: string; title: string; icon: ReactNode }[] = [
  { href: "/today/hours", title: "Saatlerim", icon: <Hourglass /> },
  { href: "/today/pool", title: "Vardiya havuzu", icon: <Repeat /> },
  { href: "/today/trades", title: "Vardiya takası", icon: <ArrowLeftRight /> },
  { href: "/today/timeoff", title: "İzin talebi", icon: <CalendarPlus /> },
  { href: "/today/availability", title: "Müsaitliğim", icon: <CalendarX2 /> },
  { href: "/today/tasks", title: "Görevlerim", icon: <ListChecks /> },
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
  const rangeStart = `${weekStart}T00:00:00.000Z`;
  const rangeEnd = `${addDaysIso(weekStart, 28)}T00:00:00.000Z`;
  const [me, shifts, offers, checklists, pulse, documents, tips, clocks, jar] = await Promise.all([
    getMe(),
    getMyShifts(rangeStart, rangeEnd),
    getMyCoverOffers().catch(() => []),
    getMyChecklists().catch(() => []),
    getMyPulse().catch(() => null),
    getMyDocuments().catch(() => []),
    getMyTips().catch(() => []),
    getMyTimeClocks(today, today, true).catch(() => []), // açık kayıt eskiyse de gelir
    cookies(),
  ]);

  const now = nowWallClock();
  const branch = workingBranch(me, shifts, now);
  const unread = branch
    ? (await getShiftNotes(branch.id, addDaysIso(today, -1), today).catch(() => [])).filter((n) => !n.readByMe)
    : [];
  const sorted = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const todayShift = sorted.find((s) => s.startTime.slice(0, 10) === today) ?? null;
  const nextShift = sorted.find((s) => s.startTime.slice(0, 10) > today) ?? null;
  const inside = clocks.find((c) => c.checkOutTime === null) ?? null;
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

      <InstallCard />

      <StaffCover offers={offers} now={now} />

      <Card>
        <CardBody className="space-y-4">
          <p className="text-[13px] text-muted">Bugünkü vardiyan</p>
          {todayShift ? (
            <div>
              <p className="text-[28px] font-semibold leading-9 tracking-tight tabular-nums text-ink">
                {formatTime(todayShift.startTime)} – {formatTime(todayShift.endTime)}
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm text-muted">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ backgroundColor: positionTone(todayShift.positionColor) }}
                />
                {todayShift.positionName}
              </p>
              {SHIFT_STATUS[todayShift.status] && (
                <Badge tone={SHIFT_STATUS[todayShift.status].tone} className="mt-2">
                  {SHIFT_STATUS[todayShift.status].label}
                </Badge>
              )}
            </div>
          ) : (
            <div>
              <p className="text-lg font-semibold text-ink">Bugün vardiyan yok</p>
              {nextShift && (
                <p className="mt-1 text-sm text-muted">
                  Sıradaki vardiyan:{" "}
                  <span className="font-medium tabular-nums text-ink-soft">
                    {formatDayShort(nextShift.startTime)}, {formatTime(nextShift.startTime)} – {formatTime(nextShift.endTime)}
                  </span>
                </p>
              )}
            </div>
          )}
          {inside && (
            <Badge tone="success" dot>
              İçeridesin, giriş {formatTime(inside.checkInTime)}
            </Badge>
          )}
          <ButtonLink href="/today/clock" size="lg" fullWidth leftIcon={<Clock />}>
            Giriş / çıkış yap
          </ButtonLink>
        </CardBody>
      </Card>

      {pulse && pulse.score === null && jar.get(PULSE_SKIP_COOKIE)?.value !== pulse.timeClockId && (
        <PulseCard key={pulse.timeClockId} pulse={pulse} />
      )}

      {branch && <StaffHandover notes={unread} branchId={branch.id} userId={me.userId} />}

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

      {/* Tek kart, ince çizgili hücreler. Tek sayıda bağlantı kalırsa sonuncusu satırı doldurur. */}
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-card [&>li:last-child:nth-child(odd)]:col-span-2">
        {[...QUICK, ...(tips.length > 0 ? [TIPS] : []), ...(documents.length > 0 ? [DOCUMENTS] : [])].map((q) => (
          <li key={q.href}>
            <Link
              href={q.href}
              className="flex h-full min-h-14 items-center gap-3 bg-surface px-4 py-3 transition-colors hover:bg-subtle active:bg-subtle focus-visible:-outline-offset-2!"
            >
              <span className="shrink-0 text-muted [&_svg]:size-[18px]">{q.icon}</span>
              <span className="min-w-0 text-sm font-medium leading-5 text-ink">{q.title}</span>
            </Link>
          </li>
        ))}
      </ul>

    </div>
  );
}
