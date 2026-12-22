import Link from "next/link";
import { positionTone } from "@/lib/position-color";
import { NOTE_CATEGORY, dayLabel } from "@/lib/notes";
import { NoteCategory, ShiftStatus } from "@/lib/types";
import type { BranchDto, OpenCoverDto, ShiftDto, TimeOffRequestDto, ShiftNoteDto, StaffDto, PositionDto, PendingShiftSwapDto, ShiftTradeDto, SetupGuideDto } from "@/lib/types";
import { ArrowRight, CalendarCheck, CircleCheck, Clock, MessageSquare, Users, CalendarX2 } from "lucide-react";
import { Avatar, Badge, Card, CardHeader, ButtonLink, EmptyState, StatCard } from "@/components/ui";
import { addDaysIso, formatDayLong, formatDayRange, formatInstantTime, formatTime, greeting, mondayOf } from "@/lib/date";
import { formatHours } from "@/lib/format";
import { TIME_OFF_TYPE } from "@/lib/status";
import PoolRequests from "./PoolRequests";
import TradeRequests from "./TradeRequests";
import SetupGuide from "./SetupGuide";

function shiftHours(s: ShiftDto): number {
  return Math.max(0, (Date.parse(s.endTime) - Date.parse(s.startTime)) / 3_600_000);
}

export default function DashboardBoard({
  branch,
  todayShifts,
  weekShifts,
  unpublishedWeek,
  covers,
  lateChecklists,
  outReadings,
  pendingTimeOffs,
  pendingAvailabilities,
  recentNotes,
  openNotes,
  struggling,
  staffList,
  positions,
  poolRequests,
  tradeRequests,
  guide,
  canApprove,
  userName,
  todayStr,
}: {
  branch: BranchDto;
  todayShifts: ShiftDto[];
  weekShifts: ShiftDto[];
  unpublishedWeek: { weekStart: string; drafts: number } | null;
  covers: OpenCoverDto[];
  lateChecklists: string[];
  outReadings: number;
  pendingTimeOffs: TimeOffRequestDto[];
  pendingAvailabilities: number;
  recentNotes: ShiftNoteDto[]; // dün ve bugün
  openNotes: ShiftNoteDto[]; // hallolmamış arıza ve biten ürünler
  struggling: string[]; // son üç vardiya cevabının üçü de zor olanlar
  staffList: StaffDto[];
  positions: PositionDto[];
  poolRequests: PendingShiftSwapDto[];
  tradeRequests: ShiftTradeDto[];
  guide: SetupGuideDto | null; // yalnız sahip, kurulum bitene kadar
  canApprove: boolean;
  userName: string;
  todayStr: string;
}) {
  const firstName = userName.trim().split(/\s+/)[0] ?? "";
  const sorted = [...todayShifts].sort((a, b) => formatTime(a.startTime).localeCompare(formatTime(b.startTime)));
  const assignedCount = sorted.filter((s) => s.userId).length;
  const openCount = sorted.length - assignedCount;
  const plannedHours = sorted.reduce((sum, s) => sum + shiftHours(s), 0);

  const drafts = weekShifts.filter((s) => s.status === ShiftStatus.Draft).length;
  const weekOpen = weekShifts.filter((s) => !s.userId && s.startTime.slice(0, 10) >= todayStr).length;
  // Yanıtsız kalan varsa önce o; bağlantı vardiyanın kendi haftasını açar.
  const stuck = covers.filter((c) => c.waiting === 0).length;
  const firstCover = covers.find((c) => c.waiting === 0) ?? covers[0];
  const todo = [
    drafts > 0 && { href: "/schedule", text: `${drafts} vardiya yayınlanmadı`, hint: "Ekip henüz görmüyor" },
    weekShifts.length > 0 && unpublishedWeek && {
      href: `/schedule?week=${unpublishedWeek.weekStart}`,
      text: `${formatDayRange(unpublishedWeek.weekStart, addDaysIso(unpublishedWeek.weekStart, 6))} haftası yayınlanmadı`,
      hint: unpublishedWeek.drafts > 0 ? `${unpublishedWeek.drafts} taslak bekliyor` : "Şablondan doldurabilir ya da bu haftayı aktarabilirsin",
    },
    covers.length > 0 && {
      href: `/schedule?week=${mondayOf(new Date(firstCover.startTime))}`,
      text: `${covers.length} vardiyaya kişi aranıyor`,
      hint:
        stuck === 0 ? "Yanıt bekleniyor"
        : covers.length === 1 ? "Sorduğun kimse gelemiyor, başkasına sor"
        : `${stuck} tanesine sorduğun kimse gelemiyor`,
    },
    outReadings > 0 && {
      href: "/checklists",
      text: `${outReadings} ölçüm sınır dışında`,
      hint: "Ne yapıldığına bak ya da yeniden ölçtür",
    },
    lateChecklists.length > 0 && {
      href: "/checklists",
      text: `${lateChecklists.length} kontrol listesi saatinde bitmedi`,
      hint: lateChecklists.join(", "),
    },
    openNotes.length > 0 && {
      href: "/shift-notes",
      text: `${openNotes.length} arıza ya da biten ürün bekliyor`,
      hint: [...new Set(openNotes.map((n) => n.subject ?? n.content))].slice(0, 3).join(", "),
    },
    struggling.length > 0 && {
      href: "/pulse",
      text: `${struggling.join(", ")} üst üste zor vardiya geçirdi`,
      hint: "Kısa bir sohbet iyi gelebilir",
    },
    weekOpen > 0 && { href: "/schedule", text: `${weekOpen} açık vardiya`, hint: "Bu hafta kimseye atanmadı" },
    pendingTimeOffs.length > 0 && { href: "/timeoff", text: `${pendingTimeOffs.length} izin talebi bekliyor`, hint: "Onayla ya da reddet" },
    pendingAvailabilities > 0 && { href: "/availability", text: `${pendingAvailabilities} müsaitlik talebi bekliyor`, hint: "Onaylarsan müsaitliğe yazılır" },
    weekShifts.length === 0 && !guide && { href: "/schedule", text: "Bu haftanın çizelgesi boş", hint: "Vardiya ekle ya da geçen haftayı kopyala" },
  ].filter((x) => !!x);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-display text-ink">
          {greeting()}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {formatDayLong(todayStr)} · {branch.name}
        </p>
      </div>

      {guide && (
        <SetupGuide
          guide={guide}
          branchId={branch.id}
          monday={mondayOf(new Date(`${todayStr}T00:00:00.000Z`))}
          positions={positions.filter((p) => p.isActive)}
        />
      )}

      {todo.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader title="Dikkat isteyenler" divider />
          <ul className="divide-y divide-line">
            {todo.map((t) => (
              <li key={t.text}>
                <Link href={t.href} className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-subtle">
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{t.text}</span>
                    <span className="block text-xs text-muted">{t.hint}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <PoolRequests requests={poolRequests} />

      <TradeRequests requests={tradeRequests} />

      <div className={canApprove ? "grid grid-cols-2 gap-4 lg:grid-cols-4" : "grid grid-cols-2 gap-4 lg:grid-cols-3"}>
        <StatCard
          label="Bugün vardiyada"
          value={assignedCount}
          hint={openCount > 0 ? `${openCount} açık vardiya` : undefined}
          icon={<CalendarCheck />}
        />
        <StatCard label="Planlı saat" value={formatHours(plannedHours)} icon={<Clock />} />
        {canApprove && (
          <StatCard
            label="Bekleyen izin"
            value={pendingTimeOffs.length}
            attention={pendingTimeOffs.length > 0}
            href="/timeoff"
            icon={<CalendarX2 />}
          />
        )}
        <StatCard label="Ekip" value={staffList.length} href={canApprove ? "/ekip" : undefined} icon={<Users />} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={canApprove ? "space-y-6 lg:col-span-2" : "space-y-6 lg:col-span-3"}>
          <Card className="overflow-hidden">
            <CardHeader
              title="Bugünkü vardiyalar"
              divider
              actions={
                <ButtonLink href="/schedule" variant="ghost" size="sm" rightIcon={<ArrowRight />}>
                  Çizelgeye git
                </ButtonLink>
              }
            />
            {sorted.length === 0 ? (
              <EmptyState
                compact
                icon={<CalendarX2 />}
                title="Bugün vardiya yok"
                description="Bugün için planlanmış bir vardiya bulunmuyor."
              />
            ) : (
              <ul className="divide-y divide-line">
                {sorted.map((shift) => {
                  const staff = staffList.find((s) => s.id === shift.userId);
                  const pos = positions.find((p) => p.id === shift.positionId);
                  const name = staff?.fullName ?? shift.userFullName;
                  return (
                    <li key={shift.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={name} size="md" className={name ? undefined : "opacity-60"} />
                        <div className="min-w-0">
                          <p className={name ? "truncate text-sm font-medium text-ink" : "truncate text-sm font-medium text-faint"}>
                            {name ?? "Açık vardiya"}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: positionTone(pos?.colorCode ?? shift.positionColor) }}
                            />
                            <span className="truncate">{pos?.name ?? shift.positionName}</span>
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-medium tabular-nums text-ink">
                          {formatTime(shift.startTime)}–{formatTime(shift.endTime)}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-muted">{formatHours(shiftHours(shift))}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Son vardiya notları"
              divider
              actions={
                <ButtonLink href="/shift-notes" variant="ghost" size="sm" rightIcon={<ArrowRight />}>
                  Deftere git
                </ButtonLink>
              }
            />
            {recentNotes.length === 0 ? (
              <EmptyState compact icon={<MessageSquare />} title="Henüz not yok" description="Yakın zamanda not bırakılmamış." />
            ) : (
              <ul className="divide-y divide-line">
                {recentNotes.slice(0, 3).map((note) => (
                  <li key={note.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={note.createdByUserName} size="xs" />
                        <span className="truncate text-[13px] font-medium text-ink">
                          {note.createdByUserName ?? "Bilinmeyen"}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted">
                        {note.category !== NoteCategory.Handover && (
                          <Badge tone={NOTE_CATEGORY[note.category].tone}>{NOTE_CATEGORY[note.category].label}</Badge>
                        )}
                        {note.noteDate === todayStr ? formatInstantTime(note.createdAt) : dayLabel(note.noteDate, todayStr)}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm text-muted">{[note.subject, note.content].filter(Boolean).join(": ")}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {canApprove && (
        <div>
          <Card className="overflow-hidden">
            <CardHeader
              title="Bekleyen izinler"
              divider
              actions={
                pendingTimeOffs.length > 0 ? (
                  <ButtonLink href="/timeoff" variant="ghost" size="sm" rightIcon={<ArrowRight />}>
                    İncele
                  </ButtonLink>
                ) : undefined
              }
            />
            {pendingTimeOffs.length === 0 ? (
              <EmptyState compact icon={<CircleCheck />} title="Bekleyen talep yok" />
            ) : (
              <ul className="divide-y divide-line">
                {pendingTimeOffs.map((req) => (
                  <li key={req.id} className="flex items-center gap-3 px-5 py-3.5">
                    <Avatar name={req.userFullName} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{req.userFullName}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {TIME_OFF_TYPE[req.type] ?? "İzin"} · {formatDayRange(req.startDate, req.endDate)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        )}
      </div>
    </div>
  );
}
