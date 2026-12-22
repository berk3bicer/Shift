"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, LayoutTemplate, Plus, Send, Undo2 } from "lucide-react";
import type { AvailabilityDto, PositionDto, CopyWeekResultDto, OpenCoverDto, ScheduleIssueDto, ScheduleTemplateDto, ScheduleDocumentDto, ShiftDto, SkillGapDto, StaffDto } from "@/lib/types";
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
  nowWallClock,
} from "@/lib/date";
import { cn } from "@/lib/cn";
import { Alert, Badge, Button, ButtonLink, Card, IconButton, PageHeader, Select, useConfirm } from "@/components/ui";
import ShiftCard from "./ShiftCard";
import ShiftModal from "./ShiftModal";
import WeekSummary from "./WeekSummary";
import WeekPicker from "./WeekPicker";
import TemplatesModal from "./TemplatesModal";
import CoverModal from "./CoverModal";
import TeamReadinessPanel from "./TeamReadinessPanel";
import CompliancePanel, { ReasonModal } from "./CompliancePanel";
import { needsReason } from "@/lib/labor-rules";
import { hasLeft } from "@/lib/roles";
import { unavailabilityFor } from "@/lib/availability";
import {
  copyWeek,
  fetchOpenCovers,
  applyTemplate,
  deleteDrafts,
  updateShift,
  deleteShift,
  publishWeek,
  fetchScheduleIssues,
  fetchScheduleDocuments,
  fetchSkillGaps,
  setLaborReason,
  ApiClientError,
} from "@/lib/api-client";
import type { OvertimeRules } from "@/lib/labor-cost";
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

// Geri bildirimde parça ayırıcı (useOptimisticList de bunu kullanır); birden çok parça liste olur.
const PART = "  •  ";

// Haftalık çizelge — tüm yönetim etkileşimleri:
//   • Gün-taşıma (sürükle) + kişi-atama (tıkla) → optimistic + rollback (applyUpdate).
//   • Oluştur (gün "+" → modal) / Sil (pop-over, onaylı, HARD) → pessimistic.
//   • Haftayı Yayınla → publish-week (toplu, kişi başı tek bildirim).
export default function ScheduleBoard({
  initialShifts,
  initialIssues,
  initialCovers,
  initialSkills,
  initialDocuments,
  weekStartIso,
  branchId,
  staff,
  positions,
  branchName,
  todayStr,
  hrefs,
  previousShifts,
  templates,
  availabilities,
  overtime,
  showCost,
  showBreakHint,
}: {
  overtime: OvertimeRules;
  showCost: boolean; // kıdemli ücret ve maliyet görmez
  showBreakHint: boolean; // kanun denetimi kapalıysa mola önerisi de çıkmaz
  availabilities: AvailabilityDto[];
  previousShifts: ShiftDto[];
  templates: ScheduleTemplateDto[];
  branchName: string;
  todayStr: string;
  hrefs: { prev: string; next: string; current: string };
  initialShifts: ShiftDto[];
  initialIssues: ScheduleIssueDto[];
  initialCovers: OpenCoverDto[];
  initialSkills: SkillGapDto[];
  initialDocuments: ScheduleDocumentDto[];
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
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [undoIds, setUndoIds] = useState<string[]>([]); // son doldurmada eklenen taslaklar
  const [undoing, setUndoing] = useState(false);
  const [issues, setIssues] = useState(initialIssues);
  const [covers, setCovers] = useState(initialCovers);
  const [skills, setSkills] = useState(initialSkills);
  const [documents, setDocuments] = useState(initialDocuments);
  const [coverFor, setCoverFor] = useState<ShiftDto | null>(null);
  const [reasonFor, setReasonFor] = useState<{ issues: ScheduleIssueDto[]; publishing: boolean } | null>(null);
  const issueRequest = useRef(0);
  const router = useRouter();
  // router.refresh() aynı key ile yeni prop getirir; useState(initial) güncellenmediği için elle eşitle.
  const [seenInitial, setSeenInitial] = useState(initialShifts);
  if (seenInitial !== initialShifts) {
    setSeenInitial(initialShifts);
    setShifts(initialShifts);
    setIssues(initialIssues);
    setCovers(initialCovers);
    setSkills(initialSkills);
    setDocuments(initialDocuments);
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

  const strictCheck = issues.some((i) => i.needsReason);
  const issuesByShift = new Map<string, string[]>();
  for (const i of issues.filter((x) => x.isLimit)) {
    for (const id of i.shiftIds) issuesByShift.set(id, [...(issuesByShift.get(id) ?? []), i.message]);
  }

  // Plan her değiştiğinde sunucudan yeniden hesaplanır; geç gelen eski yanıt yok sayılır.
  async function refreshIssues(): Promise<ScheduleIssueDto[] | null> {
    const request = ++issueRequest.current;
    const { startIso, endIso } = rangeForWeek(weekStartIso);
    Promise.all([fetchSkillGaps(branchId, startIso, endIso), fetchScheduleDocuments(branchId, startIso, endIso)])
      .then(([nextSkills, nextDocuments]) => {
        if (request !== issueRequest.current) return;
        setSkills(nextSkills);
        setDocuments(nextDocuments);
      })
      .catch(() => undefined); // yalnız bilgi; bir sonraki değişiklikte tazelenir
    try {
      const next = await fetchScheduleIssues(branchId, startIso, endIso);
      if (request === issueRequest.current) setIssues(next);
      return next;
    } catch {
      return null; // yayınlama kapısı sunucuda; liste bir sonraki değişiklikte tazelenir
    }
  }

  // Vardiya taşınınca ya da atanınca sunucu soruyu kapatır; işaret de kalksın.
  async function refreshCovers() {
    try {
      setCovers(await fetchOpenCovers(branchId));
    } catch {
      // işaret bir sonraki açılışta düzelir
    }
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
    setUndoIds([]);
    const newStart = shiftIsoByDays(shift.startTime, delta);
    const newEnd = shiftIsoByDays(shift.endTime, delta);
    await mutate({
      id: shift.id,
      optimistic: (items) =>
        items.map((s) => (s.id === shift.id ? { ...s, startTime: newStart, endTime: newEnd } : s)),
      run: () => updateShift(shift, { startTime: newStart, endTime: newEnd }),
    });
    void refreshIssues();
    void refreshCovers();
  }

  async function onAssign(shift: ShiftDto, value: string, name?: string) {
    setAssigningId(null);
    const newUserId = value === "" ? null : value;
    if (newUserId === shift.userId) return;
    setUndoIds([]);
    const newName = newUserId ? staffById.get(newUserId) ?? name ?? null : null;
    await mutate({
      id: shift.id,
      optimistic: (items) =>
        items.map((s) => (s.id === shift.id ? { ...s, userId: newUserId, userFullName: newName, status: s.status === ShiftStatus.Draft ? s.status : ShiftStatus.Published } : s)),
      run: () => updateShift(shift, { userId: newUserId }),
    });
    void refreshIssues();
    void refreshCovers();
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
    setUndoIds([]);
    setFeedback(null);
    try {
      await deleteShift(shift.id);
      setShifts((cur) => cur.filter((s) => s.id !== shift.id));
      void refreshIssues();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Silinemedi." });
    }
  }

  function onCreated(shift: ShiftDto, warnings: string[]) {
    setShifts((cur) => [...cur, shift]);
    setModalDay(null);
    setUndoIds([]);
    void refreshIssues();
    setFeedback(warnings.length > 0 ? { type: "warning", text: warnings.join(PART) } : null);
  }

  // Atomik hafta kopyası (sunucu): kaynak haftanın vardiyaları hedef haftaya TASLAK açılır;
  // aynı kişi+saat, çakışan ve izinli olanlar atlanır. Yayınlamak ayrı adım.
  async function runCopyWeek(source: string, target: string): Promise<boolean> {
    setFeedback(null);
    setShowNextLink(false);
    try {
      showFillResult(await copyWeek(branchId, source, target));
      return true;
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Hafta kopyalanamadı." });
      return false;
    }
  }

  // Kopyalama ve şablon aynı sonucu döndürür: ne eklendi, ne atlandı, kimin vardiyası açık kaldı.
  function showFillResult(res: CopyWeekResultDto) {
    const parts = [res.copied > 0 ? `${res.copied} vardiya taslak olarak eklendi.` : "Eklenecek yeni vardiya yok."];
    if (res.skipped > 0) parts.push(`${res.skipped} vardiya atlandı. ${res.reasons.join(" ")}`);
    parts.push(...res.warnings);
    setFeedback({ type: res.warnings.length > 0 ? "warning" : "success", text: parts.join(PART) });
    setUndoIds(res.shiftIds);
  }

  async function onApplyTemplate(id: string) {
    setFeedback(null);
    setShowNextLink(false);
    showFillResult(await applyTemplate(id, weekStartIso)); // hata modalda gösterilir
    setTemplatesOpen(false);
    router.refresh();
  }

  async function onUndoFill() {
    setUndoing(true);
    try {
      const deleted = await deleteDrafts(branchId, undoIds);
      setFeedback({ type: "success", text: `Geri alındı, ${deleted} taslak silindi.` });
      setShowNextLink(false);
      router.refresh();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Geri alınamadı." });
    } finally {
      setUndoIds([]);
      setUndoing(false);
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
    setUndoIds([]);
    setPublishing(true);
    setFeedback(null);
    // Kapıyı sunucu tutar; burada güncel listeyle gerekçeyi baştan soruyoruz.
    const blocking = ((await refreshIssues()) ?? issues).filter((i) => i.blocksPublish && needsReason(i));
    if (blocking.length > 0) {
      setReasonFor({ issues: blocking, publishing: true });
      setPublishing(false);
      return;
    }
    try {
      await runPublish();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Yayınlanamadı." });
      void refreshIssues();
    } finally {
      setPublishing(false);
    }
  }

  async function runPublish(reason?: string) {
    const { startIso, endIso } = rangeForWeek(weekStartIso);
    const { publishedCount, notifiedUserCount } = await publishWeek(branchId, startIso, endIso, reason);
    setShifts((cur) => cur.map((s) => (s.status === ShiftStatus.Draft ? { ...s, status: ShiftStatus.Published } : s)));
    setFeedback({
      type: "success",
      text: `${publishedCount} vardiya yayınlandı, ${notifiedUserCount} kişiye bildirim gönderildi.`,
    });
    void refreshIssues();
  }

  async function onReason(reason: string) {
    if (!reasonFor) return;
    if (reasonFor.publishing) await runPublish(reason);
    else {
      await setLaborReason(branchId, reasonFor.issues[0], reason);
      await refreshIssues();
    }
    setReasonFor(null);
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
          <ShiftCard shift={s} issues={issuesByShift.get(s.id)} strict={strictCheck} cover={covers.find((c) => c.shiftId === s.id)} />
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
                .filter((m) => (m.positionId === s.positionId && !hasLeft(m)) || m.id === s.userId)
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
            {s.endTime.slice(0, 16) > nowWallClock() && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => { setAssigningId(null); setCoverFor(s); }}
              >
                {s.userId ? "Yerine bul" : "Kişi bul"}
              </Button>
            )}
            <Button type="button" variant="danger-soft" size="sm" fullWidth onClick={() => onDelete(s)}>
              Vardiyayı sil
            </Button>
          </div>
        )}
      </div>
    );
  }

  const canUndo = undoIds.length > 0;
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
            <Button type="button" variant="secondary" size="sm" leftIcon={<LayoutTemplate />} onClick={() => setTemplatesOpen(true)}>
              Şablonlar
            </Button>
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
            title={feedback.type === "error" ? "İşlem yapılamadı" : feedback.type === "warning" ? "Uyarı" : undefined}
            onDismiss={() => setFeedback(null)}
          >
            {feedback.text.includes(PART) ? (
              <ul className="space-y-1">
                {feedback.text.split(PART).map((part) => <li key={part}>{part}</li>)}
              </ul>
            ) : (
              feedback.text
            )}
            {feedback.type !== "error" && (showNextLink || canUndo) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {showNextLink && (
                  <ButtonLink href={hrefs.next} variant="secondary" size="sm" rightIcon={<ChevronRight />}>
                    Sonraki haftaya git
                  </ButtonLink>
                )}
                {canUndo && (
                  <Button type="button" variant="secondary" size="sm" leftIcon={<Undo2 />} loading={undoing} onClick={onUndoFill}>
                    Geri al
                  </Button>
                )}
              </div>
            )}
          </Alert>
        )}

        <CompliancePanel issues={issues} onWriteReason={(i) => setReasonFor({ issues: [i], publishing: false })} />
        <TeamReadinessPanel skills={skills} documents={documents} />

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
            <div className="flex flex-wrap gap-2">
              {templates.length > 0 && (
                <Button type="button" variant="secondary" leftIcon={<LayoutTemplate />} onClick={() => setTemplatesOpen(true)}>
                  Şablondan doldur
                </Button>
              )}
              {previousShifts.length > 0 && (
                <Button type="button" variant="secondary" leftIcon={<Copy />} loading={copying} onClick={onCopyPrevious}>
                  Geçen haftayı kopyala
                </Button>
              )}
            </div>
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
          İpucu: kartı sürükleyerek başka güne taşı, karta tıklayarak kişi ata ya da yerine birini bul.
        </p>
        <p className="text-xs text-muted md:hidden">İpucu: karta dokunarak kişi ata ya da yerine birini bul.</p>

        {shifts.length > 0 && <WeekSummary shifts={shifts} positions={positions} overtime={overtime} staff={staff} showCost={showCost} issues={issues} />}
      </div>

      {modalDay && (
        <ShiftModal
          dayIso={modalDay}
          branchId={branchId}
          positions={positions}
          staff={staff}
          availabilities={availabilities}
          showBreakHint={showBreakHint}
          onClose={() => setModalDay(null)}
          onCreated={onCreated}
        />
      )}
      {coverFor && (
        <CoverModal
          shift={coverFor}
          onAssign={(userId, name) => { setCoverFor(null); void onAssign(coverFor, userId, name); }}
          onChanged={refreshCovers}
          onClose={() => setCoverFor(null)}
        />
      )}
      {templatesOpen && (
        <TemplatesModal
          templates={templates}
          branchId={branchId}
          weekStartIso={weekStartIso}
          weekLabel={weekLabel}
          shiftCount={shifts.length}
          onApply={onApplyTemplate}
          onClose={() => setTemplatesOpen(false)}
        />
      )}
      {reasonFor && (
        <ReasonModal issues={reasonFor.issues} publishing={reasonFor.publishing} onClose={() => setReasonFor(null)} onSubmit={onReason} />
      )}
      {confirmDialog}
    </>
  );
}
