"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, Plus, Send } from "lucide-react";
import type { AvailabilityDto, PositionDto, ShiftDto, StaffDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import {
  weekDays,
  shiftDay,
  formatTime,
  dayDeltaDays,
  shiftIsoByDays,
  rangeForWeek,
  addDaysIso,
  formatDayRange,
  formatDayShort,
  formatWeekdayShort,
} from "@/lib/date";
import { cn } from "@/lib/cn";
import { Alert, Badge, Button, ButtonLink, Card, IconButton, PageHeader, Select, useConfirm } from "@/components/ui";
import ShiftCard from "./ShiftCard";
import ShiftModal from "./ShiftModal";
import WeekSummary from "./WeekSummary";
import WeekPicker from "./WeekPicker";
import { unavailabilityFor } from "@/lib/availability";
import {
  copyWeek,
  updateShift,
  deleteShift,
  publishWeek,
  ApiClientError,
} from "@/lib/api-client";
import { useOptimisticList } from "@/lib/useOptimisticList";

// ── Saat-dilimi bantları ─────────────────────────────────────────────────────
// Vardiyalar başlangıç saatine göre bantlara ayrılır (solda dar etiket sütunu).
// Eşikler tek yerde — kafeye göre ayarlamak için yalnız burası değişir.
const TIME_SLOTS = [
  { label: "Sabah", untilHour: 12 },
  { label: "Gündüz", untilHour: 17 },
  { label: "Akşam", untilHour: 24 },
] as const;

// Başlangıç saatine göre dilim index'i (duvar saati — ISO'dan TZ yorumsuz).
function slotIndexOf(startIso: string): number {
  const hour = Number(formatTime(startIso).slice(0, 2));
  return TIME_SLOTS.findIndex((s) => hour < s.untilHour);
}

// Haftalık çizelge — tüm yönetim etkileşimleri:
//   • Gün-taşıma (sürükle) + kişi-atama (tıkla) → optimistic + rollback (applyUpdate).
//   • Oluştur (gün "+" → modal) / Sil (pop-over, onaylı, HARD) → pessimistic.
//   • Haftayı Yayınla → publish-week (toplu, kişi başı tek bildirim).
export default function ScheduleBoard({
  initialShifts,
  weekStartIso,
  branchId,
  staff,
  positions,
  branchName,
  todayStr,
  hrefs,
  previousShifts,
  availabilities,
  overtime,
  showCost,
}: {
  overtime: { thresholdHours: number; multiplier: number };
  showCost: boolean; // kıdemli ücret ve maliyet görmez
  availabilities: AvailabilityDto[];
  previousShifts: ShiftDto[];
  branchName: string;
  todayStr: string;
  hrefs: { prev: string; next: string; current: string };
  initialShifts: ShiftDto[];
  weekStartIso: string;
  branchId: string;
  staff: StaffDto[];
  positions: PositionDto[];
}) {
  // Optimistic+rollback çekirdeği paylaşılan hook'tan (Kanban da aynısını kullanır).
  const { items: shifts, setItems: setShifts, feedback, setFeedback, pendingId: savingId, mutate } =
    useOptimisticList<ShiftDto>(initialShifts);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [modalDay, setModalDay] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyingNext, setCopyingNext] = useState(false);
  const [showNextLink, setShowNextLink] = useState(false);
  const router = useRouter();
  // router.refresh() aynı key ile yeni prop getirir; useState(initial) güncellenmediği için elle eşitle.
  const [seenInitial, setSeenInitial] = useState(initialShifts);
  if (seenInitial !== initialShifts) {
    setSeenInitial(initialShifts);
    setShifts(initialShifts);
  }
  const { confirm, confirmDialog } = useConfirm();

  const days = weekDays(weekStartIso);
  const staffById = new Map(staff.map((s) => [s.id, s.fullName]));
  const draftCount = shifts.filter((s) => s.status === ShiftStatus.Draft).length;

  const byDay = new Map<string, ShiftDto[]>();
  for (const s of shifts) {
    const k = shiftDay(s.startTime);
    const arr = byDay.get(k) ?? [];
    arr.push(s);
    byDay.set(k, arr);
  }
  for (const arr of byDay.values()) {
    arr.sort((a, b) => formatTime(a.startTime).localeCompare(formatTime(b.startTime)));
  }

  async function onDropDay(targetDayIso: string) {
    const id = draggingId;
    setDraggingId(null);
    setOverDay(null);
    if (!id) return;
    const shift = shifts.find((s) => s.id === id);
    if (!shift) return;
    const delta = dayDeltaDays(shiftDay(shift.startTime), targetDayIso);
    if (delta === 0) return;
    const newStart = shiftIsoByDays(shift.startTime, delta);
    const newEnd = shiftIsoByDays(shift.endTime, delta);
    await mutate({
      id: shift.id,
      optimistic: (items) =>
        items.map((s) => (s.id === shift.id ? { ...s, startTime: newStart, endTime: newEnd } : s)),
      run: () => updateShift(shift, { startTime: newStart, endTime: newEnd }),
    });
  }

  function onAssign(shift: ShiftDto, value: string) {
    setAssigningId(null);
    const newUserId = value === "" ? null : value;
    if (newUserId === shift.userId) return;
    const newName = newUserId ? staffById.get(newUserId) ?? null : null;
    mutate({
      id: shift.id,
      optimistic: (items) =>
        items.map((s) => (s.id === shift.id ? { ...s, userId: newUserId, userFullName: newName } : s)),
      run: () => updateShift(shift, { userId: newUserId }),
    });
  }

  async function onDelete(shift: ShiftDto) {
    const ok = await confirm({
      title: "Vardiya silinsin mi?",
      description: "Bu vardiya kalıcı olarak silinecek. Bu işlem geri alınamaz.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setAssigningId(null);
    setFeedback(null);
    try {
      await deleteShift(shift.id);
      setShifts((cur) => cur.filter((s) => s.id !== shift.id));
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Silinemedi." });
    }
  }

  function onCreated(shift: ShiftDto, warnings: string[]) {
    setShifts((cur) => [...cur, shift]);
    setModalDay(null);
    setFeedback(warnings.length > 0 ? { type: "warning", text: warnings.join("  •  ") } : null);
  }

  // Atomik hafta kopyası (sunucu): kaynak haftanın vardiyaları hedef haftaya TASLAK açılır;
  // aynı kişi+saat, çakışan ve izinli olanlar atlanır. Yayınlamak ayrı adım.
  async function runCopyWeek(source: string, target: string): Promise<boolean> {
    setFeedback(null);
    setShowNextLink(false);
    try {
      const res = await copyWeek(branchId, source, target);
      const parts = [`${res.copied} vardiya taslak olarak eklendi.`];
      if (res.skipped > 0) {
        const why = res.reasons.length ? `: ${res.reasons.join(", ")}` : ".";
        parts.push(`${res.skipped} vardiya atlandı${why}`);
      }
      parts.push(...res.warnings);
      setFeedback({
        type: res.skipped > 0 || res.warnings.length > 0 ? "warning" : "success",
        text: parts.join("  •  "),
      });
      return true;
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Hafta kopyalanamadı." });
      return false;
    }
  }

  async function onCopyPrevious() {
    const ok = await confirm({
      title: "Geçen hafta kopyalansın mı?",
      description: `${previousShifts.length} vardiya bu haftaya taslak olarak eklenecek. Ekip, sen yayınlayana kadar bildirim almaz.`,
      confirmLabel: "Kopyala",
    });
    if (!ok) return;
    setCopying(true);
    const done = await runCopyWeek(addDaysIso(weekStartIso, -7), weekStartIso);
    setCopying(false);
    if (done) router.refresh();
  }

  async function onCopyToNext() {
    const ok = await confirm({
      title: "Bu hafta sonraki haftaya aktarılsın mı?",
      description: `${shifts.length} vardiya sonraki haftaya taslak olarak eklenecek. Ekip, sen yayınlayana kadar bildirim almaz. Aynı kişi ve saatte zaten vardiya varsa atlanır.`,
      confirmLabel: "Aktar",
    });
    if (!ok) return;
    setCopyingNext(true);
    const done = await runCopyWeek(weekStartIso, addDaysIso(weekStartIso, 7));
    setCopyingNext(false);
    if (done) setShowNextLink(true);
  }

  async function onPublishWeek() {
    if (draftCount === 0) return;
    setPublishing(true);
    setFeedback(null);
    try {
      const { startIso, endIso } = rangeForWeek(weekStartIso);
      const { publishedCount, notifiedUserCount } = await publishWeek(branchId, startIso, endIso);
      setShifts((cur) => cur.map((s) => (s.status === ShiftStatus.Draft ? { ...s, status: ShiftStatus.Published } : s)));
      setFeedback({
        type: "success",
        text: `${publishedCount} vardiya yayınlandı, ${notifiedUserCount} kişiye bildirim gönderildi.`,
      });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Yayınlanamadı." });
    } finally {
      setPublishing(false);
    }
  }

  // Kart + kişi-atama paneli — ızgara ve ajanda ortak. Sürükle yalnız ızgarada.
  function renderShift(s: ShiftDto, drag: boolean) {
    return (
      <div key={s.id}>
        <div
          draggable={drag}
          onDragStart={drag ? (e) => {
            e.dataTransfer.setData("text/plain", s.id);
            e.dataTransfer.effectAllowed = "move";
            setDraggingId(s.id);
          } : undefined}
          onDragEnd={drag ? () => { setDraggingId(null); setOverDay(null); } : undefined}
          onClick={() => setAssigningId((cur) => (cur === s.id ? null : s.id))}
          className={cn("cursor-pointer rounded-lg transition-[opacity,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100", draggingId === s.id && "scale-[0.97] opacity-40", savingId === s.id && "animate-pulse")}
          title={drag ? "Tıkla: kişi ata / sil · Sürükle: başka güne taşı" : "Dokun: kişi ata / sil"}
        >
          <ShiftCard shift={s} />
        </div>

        {assigningId === s.id && (
          <div
            className="mt-1.5 origin-top animate-pop-in space-y-2 rounded-lg border border-line bg-subtle p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <Select
              autoFocus
              aria-label="Kişi ata"
              defaultValue={s.userId ?? ""}
              onChange={(e) => onAssign(s, e.target.value)}
              className="h-8! text-xs!"
            >
              <option value="">Açık vardiya (atama yok)</option>
              {/* Vardiyanın pozisyonundaki kişiler; atanmış kişi her durumda listede kalır. */}
              {staff
                .filter((m) => m.positionId === s.positionId || m.id === s.userId)
                .map((m) => {
                  const busy = unavailabilityFor(availabilities, m.id, s.startTime, formatTime(s.startTime), formatTime(s.endTime));
                  return (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                      {busy.length ? ` (müsait değil${busy[0].reason ? `: ${busy[0].reason}` : ""})` : ""}
                    </option>
                  );
                })}
            </Select>
            <Button type="button" variant="danger-soft" size="sm" fullWidth onClick={() => onDelete(s)}>
              Vardiyayı sil
            </Button>
          </div>
        )}
      </div>
    );
  }

  const weekLabel = formatDayRange(weekStartIso, addDaysIso(weekStartIso, 6));
  const visibleSlots = TIME_SLOTS.map((slot, si) => ({ slot, si })).filter(({ si }) =>
    shifts.some((s) => slotIndexOf(s.startTime) === si),
  );
  const rows = visibleSlots.length > 0 ? visibleSlots : [{ slot: null, si: -1 }];
  const GRID = "grid grid-cols-[64px_repeat(7,minmax(0,1fr))]";

  return (
    <>
      <PageHeader
        title="Çizelge"
        description={branchName}
        actions={
          <>
            <div className="flex items-center gap-1">
              <ButtonLink href={hrefs.prev} variant="ghost" size="sm" iconOnly aria-label="Önceki hafta" title="Önceki hafta">
                <ChevronLeft />
              </ButtonLink>
              <ButtonLink href={hrefs.next} variant="ghost" size="sm" iconOnly aria-label="Sonraki hafta" title="Sonraki hafta">
                <ChevronRight />
              </ButtonLink>
            </div>
            <ButtonLink href={hrefs.current} variant="secondary" size="sm">Bu hafta</ButtonLink>
            <WeekPicker weekStartIso={weekStartIso} todayIso={todayStr} label={weekLabel} />
            {shifts.length > 0 && (
              <Button type="button" variant="secondary" size="sm" leftIcon={<Copy />} loading={copyingNext} onClick={onCopyToNext}>
                Sonraki haftaya aktar
              </Button>
            )}
            <Button
              type="button"
              onClick={onPublishWeek}
              disabled={draftCount === 0}
              loading={publishing}
              leftIcon={<Send />}
            >
              {`Haftayı yayınla${draftCount ? ` (${draftCount} taslak)` : ""}`}
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        {feedback && (
          <Alert
            tone={feedback.type === "error" ? "danger" : feedback.type}
            title={feedback.type === "error" ? "İşlem geri alındı" : feedback.type === "warning" ? "Uyarı" : undefined}
            onDismiss={() => setFeedback(null)}
          >
            {feedback.text}
            {showNextLink && feedback.type !== "error" && (
              <div className="mt-2">
                <ButtonLink href={hrefs.next} variant="secondary" size="sm" rightIcon={<ChevronRight />}>
                  Sonraki haftaya git
                </ButtonLink>
              </div>
            )}
          </Alert>
        )}

        {shifts.length === 0 && (
          <Card className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-heading text-ink">Bu hafta henüz boş</h2>
              <p className="mt-0.5 text-sm text-muted">
                {previousShifts.length
                  ? `Geçen haftada ${previousShifts.length} vardiya var. Kopyalayıp üzerinde oynayabilirsin.`
                  : "Gün başlığındaki artı ile ilk vardiyayı ekle."}
              </p>
            </div>
            {previousShifts.length > 0 && (
              <Button type="button" variant="secondary" leftIcon={<Copy />} loading={copying} onClick={onCopyPrevious}>
                Geçen haftayı kopyala
              </Button>
            )}
          </Card>
        )}

        <Card className="divide-y divide-line md:hidden">
          {days.map((day) => {
            const dayShifts = byDay.get(day.iso) ?? [];
            const isToday = day.iso === todayStr;
            return (
              <section key={day.iso} className={cn("space-y-3 p-4", isToday && "bg-accent-soft/30")}>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-ink">
                    {formatWeekdayShort(day.iso)} {formatDayShort(day.iso)}
                  </h2>
                  {isToday && <Badge tone="accent">Bugün</Badge>}
                  <span className="ml-auto text-xs text-muted tabular-nums">{dayShifts.length} vardiya</span>
                  <IconButton label={`${day.name} ${day.label} için vardiya ekle`} size="sm" type="button" onClick={() => setModalDay(day.iso)}>
                    <Plus />
                  </IconButton>
                </div>
                {dayShifts.length === 0 ? (
                  <p className="text-sm text-muted">Vardiya yok</p>
                ) : (
                  <div className="space-y-2">{dayShifts.map((s) => renderShift(s, false))}</div>
                )}
              </section>
            );
          })}
        </Card>

        <Card className="hidden overflow-x-auto md:block">
          <div className="min-w-[880px]">
            <div className={cn(GRID, "border-b border-line")}>
              <div />
              {days.map((day) => {
                const isToday = day.iso === todayStr;
                return (
                  <div
                    key={day.iso}
                    className={cn(
                      "flex items-center justify-between gap-1 border-l border-line px-3 py-2.5",
                      isToday || overDay === day.iso ? "bg-accent-soft" : "",
                    )}
                  >
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-xs text-muted">{day.name}</span>
                      <span className="text-sm font-semibold text-ink tabular-nums">{Number(day.iso.slice(8, 10))}</span>
                      {isToday && <span aria-hidden="true" className="size-1.5 self-center rounded-full bg-accent" />}
                    </div>
                    <IconButton label={`${day.name} ${day.label} için vardiya ekle`} size="sm" type="button" onClick={() => setModalDay(day.iso)}>
                      <Plus />
                    </IconButton>
                  </div>
                );
              })}
            </div>

            {rows.map(({ slot, si }, ri) => (
              <div key={slot?.label ?? "bos"} className={cn(GRID, ri > 0 && "border-t border-line")}>
                <div className="px-3 py-3">
                  {slot && <span className="text-label uppercase text-muted">{slot.label}</span>}
                </div>
                {days.map((day) => {
                  const cellShifts = (byDay.get(day.iso) ?? []).filter((s) => slotIndexOf(s.startTime) === si);
                  const isOver = overDay === day.iso;
                  const isToday = day.iso === todayStr;
                  return (
                    <div
                      key={day.iso}
                      onDragOver={(e) => { e.preventDefault(); if (overDay !== day.iso) setOverDay(day.iso); }}
                      onDragLeave={() => setOverDay((d) => (d === day.iso ? null : d))}
                      onDrop={() => onDropDay(day.iso)}
                      className={cn(
                        "min-h-[112px] space-y-2 border-l border-line p-2 transition-colors",
                        isOver ? "bg-accent-soft/60 ring-1 ring-inset ring-accent/40" : isToday && "bg-accent-soft/30",
                      )}
                    >
                      {cellShifts.map((s) => renderShift(s, true))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </Card>

        <p className="hidden text-xs text-muted md:block">
          İpucu: kartı sürükleyerek başka güne taşı, karta tıklayarak kişi ata.
        </p>
        <p className="text-xs text-muted md:hidden">İpucu: karta dokunarak kişi ata.</p>

        {shifts.length > 0 && <WeekSummary shifts={shifts} positions={positions} overtime={overtime} staff={staff} showCost={showCost} />}
      </div>

      {modalDay && (
        <ShiftModal
          dayIso={modalDay}
          branchId={branchId}
          positions={positions}
          staff={staff}
          availabilities={availabilities}
          onClose={() => setModalDay(null)}
          onCreated={onCreated}
        />
      )}
      {confirmDialog}
    </>
  );
}
