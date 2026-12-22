import { ArrowLeftRight, CalendarPlus, CalendarX2, ChevronRight, ClipboardCheck, Clock, ListChecks, Megaphone, NotebookPen, Repeat } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getMe, getMyShifts } from "@/lib/api-server";
import { addDaysIso, formatDayLong, formatDayShort, formatTime, greeting, todayIso, thisMondayIso } from "@/lib/date";
import { SHIFT_STATUS } from "@/lib/status";
import { Badge, ButtonLink, Card, CardBody } from "@/components/ui";
import InstallHint from "@/components/staff/InstallHint";

export const metadata = { title: "Bugün | Shiftle" };

// Personel ana ekranı: selamlama + bugünün vardiyası + hızlı erişim.
// Pencere: bu haftanın Pazartesi'sinden +4 hafta (Vardiyalarım ile aynı).
const QUICK: { href: string; title: string; desc: string; icon: ReactNode }[] = [
  { href: "/today/pool", title: "Vardiya havuzu", desc: "Vardiya bırak ya da al", icon: <Repeat /> },
  { href: "/today/trades", title: "Vardiya takası", desc: "Arkadaşınla vardiya ya da hafta değiş", icon: <ArrowLeftRight /> },
  { href: "/today/timeoff", title: "İzin talebi", desc: "Yeni talep oluştur, geçmişine bak", icon: <CalendarPlus /> },
  { href: "/today/availability", title: "Müsaitliğim", desc: "Her hafta çalışamayacağın saatleri bildir", icon: <CalendarX2 /> },
  { href: "/today/tasks", title: "Görevlerim", desc: "Sana ve pozisyonuna atanan işler", icon: <ListChecks /> },
  { href: "/today/checklists", title: "Kontrol listeleri", desc: "Açılış ve kapanış adımlarını işaretle", icon: <ClipboardCheck /> },
  { href: "/today/notes", title: "Vardiya defteri", desc: "Sonraki vardiyaya not bırak", icon: <NotebookPen /> },
  { href: "/today/announcements", title: "Duyurular", desc: "Yöneticinin ekibe yazdıkları", icon: <Megaphone /> },
];

export default async function StaffTodayPage() {
  const weekStart = thisMondayIso();
  const rangeStart = `${weekStart}T00:00:00.000Z`;
  const rangeEnd = `${addDaysIso(weekStart, 28)}T00:00:00.000Z`;
  const [me, shifts] = await Promise.all([getMe(), getMyShifts(rangeStart, rangeEnd)]);

  const today = todayIso();
  const sorted = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const todayShift = sorted.find((s) => s.startTime.slice(0, 10) === today) ?? null;
  const nextShift = sorted.find((s) => s.startTime.slice(0, 10) > today) ?? null;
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

      <Card>
        <CardBody className="space-y-4 p-5">
          <p className="text-label uppercase text-faint">Bugünkü vardiyan</p>
          {todayShift ? (
            <div>
              <p className="text-2xl font-semibold tabular-nums text-ink">
                {formatTime(todayShift.startTime)} – {formatTime(todayShift.endTime)}
              </p>
              <p className="mt-1.5 flex items-center gap-2 text-sm text-muted">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-faint"
                  style={{ backgroundColor: todayShift.positionColor ?? undefined }}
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
          <ButtonLink href="/today/clock" size="lg" fullWidth leftIcon={<Clock />}>
            Giriş / çıkış yap
          </ButtonLink>
        </CardBody>
      </Card>

      <Card>
        <ul className="divide-y divide-line">
          {QUICK.map((q) => (
            <li key={q.href}>
              <Link
                href={q.href}
                className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-subtle"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-muted [&_svg]:size-4">
                  {q.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{q.title}</span>
                  <span className="block text-[13px] text-muted">{q.desc}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <InstallHint />
    </div>
  );
}
