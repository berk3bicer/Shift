import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import { getMe, getMyChecklists, getMyPoolOffers, getMyShifts, getMyTasks, getShiftPoolState, getTeamSchedule } from "@/lib/api-server";
import { addDaysIso, formatDayLong, formatTime, nowWallClock, thisMondayIso, todayIso } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import { coworkers, shiftTasks, togetherSpan } from "@/lib/shift-day";
import { hasStarted, hoursText } from "@/lib/shift-swap";
import { ShiftStatus } from "@/lib/types";
import TaskDue from "@/components/tasks/TaskDue";
import { ButtonLink, Card, CardBody, CardHeader } from "@/components/ui";

export const metadata = { title: "Vardiyan | Shiftle" };

// Tek vardiya: saat, kimlerle, o günün işleri, takas ve havuz. Yalnız kişinin kendi yayınlanmış
// vardiyası açılır; silinmiş, başkasına geçmiş ya da eski vardiyanın bağlantısı listeye döner.
export default async function StaffShiftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const monday = thisMondayIso();
  const shift = (await getMyShifts(`${monday}T00:00:00.000Z`, `${addDaysIso(monday, 28)}T00:00:00.000Z`)).find((s) => s.id === id);
  if (!shift) redirect("/today/shifts");

  const today = todayIso();
  const now = nowWallClock();
  const ended = shift.endTime.slice(0, 16) <= now;
  const isToday = shift.startTime.slice(0, 10) === today;
  // Alınamayan bölüm çıkmaz, sayfanın kalanı durur.
  const [me, team, tasks, checklists, offers, pool] = await Promise.all([
    getMe(),
    getTeamSchedule(shift.branchId, shift.startTime, shift.endTime).catch(() => null),
    ended ? null : getMyTasks().catch(() => null),
    ended || !isToday ? [] : getMyChecklists().catch(() => []),
    getMyPoolOffers().catch(() => []),
    getShiftPoolState().catch(() => ({ closed: true })),
  ]);

  const branch = me.branches.find((b) => b.id === shift.branchId)?.name ?? null;
  const people = team && coworkers(team.shifts, shift);
  const jobs = tasks && shiftTasks(tasks, shift, today);
  const lists = checklists.filter((c) => branch === null || c.branchName === branch);

  const upcoming = !hasStarted(shift, now);
  const offer = offers.find((o) => o.shiftId === shift.id);
  const inPool = upcoming && (!!offer || shift.status === ShiftStatus.UpForGrabs);
  const movable = upcoming && !inPool && (shift.status === ShiftStatus.Published || shift.status === ShiftStatus.Filled);

  return (
    <div className="max-w-2xl space-y-4">
      <ButtonLink href="/today/shifts" variant="ghost" size="sm" leftIcon={<ChevronLeft />} className="-ml-2 mb-0!">
        Vardiyalar
      </ButtonLink>

      <header>
        <h1 className="text-title text-ink">{formatDayLong(shift.startTime)}</h1>
        <p className="mt-2 text-display tabular-nums text-ink">{hoursText(shift)}</p>
        <p className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(shift.positionColor) }} />
          <span className="min-w-0 wrap-anywhere">{shift.positionName}{branch && `, ${branch}`}</span>
        </p>
        {shift.notes && <p className="mt-3 whitespace-pre-line rounded-lg bg-subtle px-3.5 py-2.5 text-sm text-ink wrap-anywhere">{shift.notes}</p>}
      </header>

      {people && (
        <Card>
          <CardHeader divider title={ended ? "Birlikte çalıştıkların" : "Birlikte çalışacakların"} />
          {people.length === 0 ? (
            <CardBody><p className="text-sm text-muted">Bu saatlerde çizelgede senden başka kimse yok.</p></CardBody>
          ) : (
            <ul className="divide-y divide-line">
              {people.map((p) => (
                <li key={p.userId} className="px-5 py-3">
                  <div className="flex items-baseline justify-between gap-4 text-sm">
                    <p className="min-w-0 wrap-anywhere">
                      <span className="font-medium text-ink">{p.name}</span>
                      <span className="ml-2 text-[13px] text-muted">{[...new Set(p.shifts.map((s) => s.positionName))].join(", ")}</span>
                    </p>
                    <p className="shrink-0 text-right text-[13px] tabular-nums text-ink-soft">{p.shifts.map(hoursText).join(", ")}</p>
                  </div>
                  <div aria-hidden="true" className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    {p.shifts.map((s) => {
                      const { left, width } = togetherSpan(s, shift);
                      return <span key={s.id} className="absolute inset-y-0 rounded-full" style={{ left: `${left}%`, width: `${width}%`, backgroundColor: positionTone(s.positionColor) }} />;
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {(jobs || lists.length > 0) && (
        <Card>
          <CardHeader divider title={isToday ? "Bugün sana düşen işler" : "O gün sana düşen işler"} />
          {lists.length === 0 && jobs?.length === 0 ? (
            <CardBody><p className="text-sm text-muted">Şimdilik bu güne yazılmış bir iş yok.</p></CardBody>
          ) : (
            <ul className="divide-y divide-line">
              {lists.map((c) => (
                <JobRow key={c.runId} href="/today/checklists" title={c.name}>
                  <span className="text-[13px] tabular-nums text-muted">{c.done}/{c.total} madde, bitirme saati {formatTime(c.dueAt)}</span>
                </JobRow>
              ))}
              {jobs?.map((t) => (
                <JobRow key={t.id} href="/today/tasks" title={t.title}>
                  {isToday && t.dueDate && t.dueDate.slice(0, 10) < today && <TaskDue task={t} />}
                </JobRow>
              ))}
            </ul>
          )}
        </Card>
      )}

      {inPool && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-ink">{offer?.awaitingApproval ? "Havuza bırakma talebin yönetici onayında." : "Havuzda, biri alana kadar senin."}</p>
          <ButtonLink href="/today/pool?bolum=birak" variant="secondary" size="lg" leftIcon={<Repeat />}>Havuzu aç</ButtonLink>
        </div>
      )}
      {movable && (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <ButtonLink href={`/today/trades?vardiya=${shift.id}`} variant="secondary" size="lg" leftIcon={<ArrowLeftRight />}>Takas öner</ButtonLink>
          {shift.status === ShiftStatus.Published && !pool.closed && (
            <ButtonLink href={`/today/pool?vardiya=${shift.id}`} variant="secondary" size="lg" leftIcon={<Repeat />}>Havuza bırak</ButtonLink>
          )}
        </div>
      )}
    </div>
  );
}

function JobRow({ href, title, children }: { href: string; title: string; children?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-12 items-center gap-3 px-5 py-3 transition-colors hover:bg-subtle">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink wrap-anywhere">{title}</span>
          {children}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
      </Link>
    </li>
  );
}
