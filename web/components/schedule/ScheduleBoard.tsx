"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Copy, LayoutTemplate, Printer, Send, Undo2, Users } from "lucide-react";
import { unreachedNote } from "@/lib/publish-reminder";
import type { AvailabilityDto, CommonTimeDto, PositionDto, CopyWeekResultDto, OpenCoverDto, ScheduleIssueDto, ScheduleTemplateDto, ScheduleDocumentDto, ShiftDto, SkillGapDto, StaffDto, TimeOffRequestDto } from "@/lib/types";
import { ShiftStatus } from "@/lib/types";
import {
  weekDays,
  shiftDay,
  formatTime,
  rangeForWeek,
  addDaysIso,
  formatDayLong,
  formatDayRange,
} from "@/lib/date";
import { cn } from "@/lib/cn";
import { usePilot } from "@/components/shell/PilotContext";
import { ActionMenu, Alert, Button, ButtonLink, Card, EmptyState, IconButton, PageHeader, PeriodNav, useConfirm } from "@/components/ui";
import ShiftCard, { shiftNotes } from "./ShiftCard";
import ShiftBlock from "./ShiftBlock";
import WeekGrid, { type DraftFocus } from "./WeekGrid";
import DayAgenda from "./DayAgenda";
import { useShiftDrag, type DropTarget } from "./useShiftDrag";
import ShiftModal, { type AddedDays } from "./ShiftModal";
import type { RecordedLeave } from "@/components/timeoff/RecordLeaveModal";
import type { LeavePerson } from "@/lib/roles";
import { DAY_LABELS } from "@/lib/availability";
import { useDropQuery } from "@/lib/useDropQuery";
import WeekSummary from "./WeekSummary";
import WeekPicker from "./WeekPicker";
import TemplatesModal from "./TemplatesModal";
import SheetModal from "./SheetModal";
import CoverModal from "./CoverModal";
import PublishModal from "./PublishModal";
import { publishCheck, type LeaveCheck } from "@/lib/publish-check";
import TeamReadinessPanel from "./TeamReadinessPanel";
import CompliancePanel, { ReasonModal } from "./CompliancePanel";
import { buildScheduleGrid, checkPlacement, dayOffLabel, gridPeople, type GridRow } from "@/lib/schedule-grid";
import {
  copyWeek,
  createShift,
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
import { paidHours, type OvertimeRules } from "@/lib/labor-cost";
import { useOptimisticList } from "@/lib/useOptimisticList";

// Geri bildirimde parça ayırıcı (useOptimisticList de bunu kullanır); birden çok parça liste olur.
const PART = "  •  ";

const UNDO_MS = 8000;

type Placement = Pick<ShiftDto, "userId" | "startTime" | "endTime" | "positionId" | "positionName" | "positionColor">;
// Son sürüklemeyi geri almak için: taşınan eski yerine döner, kopya silinir.
type Undo = { text: string } & ({ shift: ShiftDto; back: Placement } | { copyId: string });

// Haftalık çizelge: durum ve işlemler burada, çizim WeekGrid (tablo) ve DayAgenda'da (telefon).
//   • Sürükle: gün ve kişi tek adımda değişir (optimistic + geri alma), Alt ile kopyalar.
//   • Karta tıkla: düzenleme penceresi (kişi, gün, saat, görev, yerine bul, sil).
//   • Boş hücre: o kişi ve gün seçili ekleme.
//   • Haftayı yayınla: önce kontrol penceresi, sonra toplu, kişi başı tek bildirim.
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
  timeOff,
  commonTimes,
  leavePeople,
  overtime,
  showCost,
  showBreakHint,
  openNew = false,
  showDrafts = false,
  leaveCheck,
}: {
  showDrafts?: boolean; // ana sayfadaki taslak satırından gelince taslaklar öne çıkık açılır
  leaveCheck: LeaveCheck;
  openNew?: boolean; // ana sayfadaki kısayoldan gelince bugüne vardiya ekleme açık başlar
  overtime: OvertimeRules;
  showCost: boolean; // kıdemli ücret ve maliyet görmez
  showBreakHint: boolean; // kanun denetimi kapalıysa mola önerisi de çıkmaz
  availabilities: AvailabilityDto[];
  timeOff: TimeOffRequestDto[]; // kıdemli izinleri okuyamaz, onda boş gelir
  commonTimes: CommonTimeDto[]; // önceki dört haftanın saatleri
  leavePeople: LeavePerson[]; // adına izin işleyebildiklerim; izin yetkisi yoksa boş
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
  const [editing, setEditing] = useState<ShiftDto | null>(null);
  const [adding, setAdding] = useState<{ userId: string | null; dayIso: string; positionId?: string } | null>(openNew ? { userId: null, dayIso: todayStr } : null);
  useDropQuery(openNew);
  const [lastTimes, setLastTimes] = useState({ start: "09:00", end: "17:00" }); // art arda eklerken son saat gelir
  const [landedId, setLandedId] = useState<string | null>(null); // az önce bırakılan kart
  const [undo, setUndo] = useState<Undo | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyingNext, setCopyingNext] = useState(false);
  const [showNextLink, setShowNextLink] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [undoIds, setUndoIds] = useState<string[]>([]); // son doldurmada eklenen taslaklar
  const [undoing, setUndoing] = useState(false);
  const [issues, setIssues] = useState(initialIssues);
  const [covers, setCovers] = useState(initialCovers);
  const [skills, setSkills] = useState(initialSkills);
  const [documents, setDocuments] = useState(initialDocuments);
  const [coverFor, setCoverFor] = useState<ShiftDto | null>(null);
  const [reasonFor, setReasonFor] = useState<ScheduleIssueDto | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [checksFailed, setChecksFailed] = useState(false); // yayın penceresi eksik denetimle "sorun yok" demesin
  const [focus, setFocus] = useState<DraftFocus>(showDrafts ? "week" : null);
  const issueRequest = useRef(0);
  const pilot = usePilot(); // pilotta belge işi kapalı, hiç sorulmaz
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
  const drafts = new Map<string, number>();
  for (const s of shifts) if (s.status === ShiftStatus.Draft) drafts.set(shiftDay(s.startTime), (drafts.get(shiftDay(s.startTime)) ?? 0) + 1);
  const draftCount = [...drafts.values()].reduce((a, b) => a + b, 0);
  // Öne çıkan taslak kalmadıysa (yayınlandı, silindi) çizelge kendiliğinden eski hâline döner.
  const draftFocus = focus && (focus === "week" ? draftCount > 0 : drafts.has(focus)) ? focus : null;

  const grid = buildScheduleGrid({ shifts, people: gridPeople(staff, branchId), positions, days: days.map((d) => d.iso), hours: paidHours(shifts, overtime) });

  // Taşıma sonrası "Geri al" kısa süre durur; uyarı ve hata elle kapanır.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const strictCheck = issues.some((i) => i.needsReason);
  const issuesByShift = new Map<string, string[]>();
  for (const i of issues.filter((x) => x.isLimit)) {
    for (const id of i.shiftIds) issuesByShift.set(id, [...(issuesByShift.get(id) ?? []), i.message]);
  }

  // Plan her değiştiğinde sunucudan yeniden hesaplanır; geç gelen eski yanıt yok sayılır.
  // Üç denetimden biri okunamazsa false döner. Göremediği denetim (yetkisi yok, 403) eksik sayılmaz.
  async function refreshIssues(): Promise<boolean> {
    const request = ++issueRequest.current;
    const { startIso, endIso } = rangeForWeek(weekStartIso);
    const load = <T,>(read: Promise<T[]>, set: (next: T[]) => void) =>
      read
        .catch((e) => {
          if (e instanceof ApiClientError && e.status === 403) return [];
          throw e;
        })
        .then((next) => { if (request === issueRequest.current) set(next); });
    const results = await Promise.allSettled([
      load(fetchScheduleIssues(branchId, startIso, endIso), setIssues),
      load(fetchSkillGaps(branchId, startIso, endIso), setSkills),
      ...(pilot ? [] : [load(fetchScheduleDocuments(branchId, startIso, endIso), setDocuments)]),
    ]);
    return results.every((r) => r.status === "fulfilled");
  }

  // Vardiya taşınınca ya da atanınca sunucu soruyu kapatır; işaret de kalksın.
  async function refreshCovers() {
    try {
      setCovers(await fetchOpenCovers(branchId));
    } catch {
      // işaret bir sonraki açılışta düzelir
    }
  }

  const placeName = (to: DropTarget) => `${to.userId ? nameOf(to.userId) : "Açık vardiyalar"}, ${formatDayLong(to.dayIso)}`;
  const nameOf = (userId: string) => staffById.get(userId) ?? shifts.find((s) => s.userId === userId)?.userFullName ?? "Bu kişi";
  const placement = (shift: ShiftDto, to: DropTarget, copy: boolean) =>
    checkPlacement({ shift, ...to, copy, shifts, staff, positions, availabilities, timeOff });

  // Kişi, gün ya da ikisi birden: hemen ekranda değişir, sunucu kabul etmezse geri döner.
  async function change(shift: ShiftDto, next: Placement, name?: string): Promise<boolean> {
    setUndoIds([]);
    setUndo(null);
    const handedOver = next.userId !== shift.userId && shift.status !== ShiftStatus.Draft;
    const ok = await mutate({
      id: shift.id,
      optimistic: (items) =>
        items.map((s) =>
          s.id === shift.id
            ? { ...s, ...next, userFullName: next.userId ? name ?? nameOf(next.userId) : null, status: handedOver ? ShiftStatus.Published : s.status }
            : s,
        ),
      run: () => updateShift(shift, next),
    });
    void refreshIssues();
    void refreshCovers();
    return ok;
  }

  async function moveShift(shift: ShiftDto, to: DropTarget) {
    const { startTime, endTime, positionId, positionName, positionColor } = placement(shift, to, false);
    const next = { userId: to.userId, startTime, endTime, positionId, positionName, positionColor };
    setLandedId(shift.id);
    // Havuzdaki ya da yerine kişi aranan vardiya taşınınca o arama kapanır, geri almak onu açmaz.
    const reversible = shift.status !== ShiftStatus.UpForGrabs && !covers.some((c) => c.shiftId === shift.id);
    if ((await change(shift, next)) && reversible) {
      setUndo({ text: `Taşındı: ${placeName(to)}`, shift: { ...shift, ...next }, back: shift });
    }
  }

  async function copyShift(shift: ShiftDto, to: DropTarget) {
    const { startTime, endTime, positionId, positionName, positionColor } = placement(shift, to, true);
    const next = { positionId, userId: to.userId, startTime, endTime, notes: shift.notes };
    setUndoIds([]);
    setUndo(null);
    setFeedback(null);
    try {
      const { shiftId, warnings } = await createShift({ branchId, ...next });
      setLandedId(shiftId);
      setShifts((cur) => [...cur, { ...shift, ...next, positionName, positionColor, id: shiftId, userFullName: to.userId ? nameOf(to.userId) : null, status: ShiftStatus.Draft }]);
      if (warnings.length > 0) setFeedback({ type: "warning", text: warnings.join(PART) });
      setUndo({ text: `Taslak olarak kopyalandı: ${placeName(to)}`, copyId: shiftId });
      void refreshIssues();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Kopyalanamadı. Tekrar dene." });
    }
  }

  const staysPut = (shift: ShiftDto, to: DropTarget) => to.userId === shift.userId && to.dayIso === shiftDay(shift.startTime);
  const { drag, gridRef, overlayRef, handle } = useShiftDrag((shift, to, copy) => {
    if (placement(shift, to, copy).blocked || (staysPut(shift, to) && !(copy && to.userId === null))) return false;
    void (copy ? copyShift(shift, to) : moveShift(shift, to));
    return true;
  });
  const dropCheck = drag?.over ? placement(drag.shift, drag.over, drag.copy) : null;
  // Hedefi tablo zaten vurgular; etiket yalnız ek bir bilgi varsa çıkar.
  const atHome = drag?.over && !drag.copy && staysPut(drag.shift, drag.over);
  const dragNote = atHome
    ? "Alt ya da Option tuşu kopyalar"
    : [drag?.copy && "Kopyalanacak", dropCheck?.note].filter(Boolean).join(". ");

  async function runUndo() {
    if (!undo) return;
    setUndo(null);
    setFeedback(null);
    if ("shift" in undo) {
      const { userId, startTime, endTime, positionId, positionName, positionColor } = undo.back;
      setLandedId(undo.shift.id);
      await change(undo.shift, { userId, startTime, endTime, positionId, positionName, positionColor });
      return;
    }
    try {
      await deleteShift(undo.copyId);
      setShifts((cur) => cur.filter((s) => s.id !== undo.copyId));
      void refreshIssues();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Geri alınamadı." });
    }
  }

  async function onDelete(shift: ShiftDto) {
    const ok = await confirm({
      title: "Vardiya silinsin mi?",
      description: "Bu vardiya kalıcı olarak silinecek. Bu işlem geri alınamaz.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setEditing(null);
    setUndoIds([]);
    setUndo(null);
    setFeedback(null);
    try {
      await deleteShift(shift.id);
      setShifts((cur) => cur.filter((s) => s.id !== shift.id));
      void refreshIssues();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof ApiClientError ? e.message : "Silinemedi." });
    }
  }

  function onSaved(shift: ShiftDto, warnings: string[]) {
    setShifts((cur) => (cur.some((s) => s.id === shift.id) ? cur.map((s) => (s.id === shift.id ? shift : s)) : [...cur, shift]));
    setLastTimes({ start: formatTime(shift.startTime), end: formatTime(shift.endTime) });
    setLandedId(shift.id);
    setAdding(null);
    setEditing(null);
    setUndoIds([]);
    setUndo(null);
    void refreshIssues();
    void refreshCovers();
    setFeedback(warnings.length > 0 ? { type: "warning", text: warnings.join(PART) } : null);
  }

  // Birden çok güne ekleme: hepsi taslak, "Geri al" doldurmadakiyle aynı yoldan siler.
  function onSavedDays({ shifts: added, skippedDays, warnings }: AddedDays) {
    setShifts((cur) => [...cur, ...added]);
    if (added[0]) setLastTimes({ start: formatTime(added[0].startTime), end: formatTime(added[0].endTime) });
    setAdding(null);
    setUndo(null);
    setShowNextLink(false);
    setUndoIds(added.map((s) => s.id));
    void refreshIssues();
    void refreshCovers();
    const skipped = skippedDays.map((d) => DAY_LABELS[new Date(`${d}T00:00:00Z`).getUTCDay()]).join(", ");
    const parts = [
      `${added.length} vardiya taslak olarak eklendi.`,
      ...(skipped ? [`${skipped} atlandı, o saatte vardiyası var.`] : []),
      ...warnings,
    ];
    setFeedback({ type: parts.length > 1 ? "warning" : "success", text: parts.join(PART) });
  }

  function onLeaveSaved({ userId, name, startDate, endDate }: RecordedLeave) {
    const left = shifts.filter((s) => s.userId === userId && shiftDay(s.startTime) >= startDate && shiftDay(s.startTime) <= endDate).length;
    setAdding(null);
    setUndo(null);
    setUndoIds([]);
    setShowNextLink(false);
    const parts = [`${name} için izin işlendi.`, ...(left > 0 ? [`O günlerde ${left} vardiyası duruyor.`] : [])];
    setFeedback({ type: left > 0 ? "warning" : "success", text: parts.join(PART) });
    router.refresh();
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
    setChecksFailed(!(await refreshIssues())); // pencere güncel uyarılarla açılsın
    setPublishing(false);
    setPublishOpen(true);
  }

  async function onRetryChecks() {
    if (leaveCheck === "failed") router.refresh(); // izinler sayfayla birlikte okunur
    setChecksFailed(!(await refreshIssues()));
  }

  // Kapıyı sunucu tutar: yeni bir uyarı çıktıysa liste tazelenir ve pencere gerekçe ister.
  async function onPublish(reason?: string) {
    try {
      await runPublish(reason);
      setPublishOpen(false);
    } catch (e) {
      void refreshIssues();
      throw e;
    }
  }

  async function runPublish(reason?: string) {
    const { startIso, endIso } = rangeForWeek(weekStartIso);
    const { publishedCount, notifiedUserCount } = await publishWeek(branchId, startIso, endIso, reason);
    const unreached = unreachedNote(shifts.filter((s) => s.status === ShiftStatus.Draft), staff);
    setShifts((cur) => cur.map((s) => (s.status === ShiftStatus.Draft ? { ...s, status: ShiftStatus.Published } : s)));
    setFeedback({
      type: "success",
      text: [`${publishedCount} vardiya yayınlandı, ${notifiedUserCount} kişiye bildirim gönderildi.`, unreached].filter(Boolean).join(" "),
    });
    void refreshIssues();
  }

  async function onReason(reason: string) {
    if (!reasonFor) return;
    await setLaborReason(branchId, reasonFor, reason);
    await refreshIssues();
    setReasonFor(null);
  }

  // Kişinin bu haftaki saati (görevi seçilmemişse görevi de) varsa onunla, yoksa en son girilen saatle açılır.
  function addPreset({ userId, dayIso, positionId }: { userId: string | null; dayIso: string; positionId?: string }) {
    const known = userId ? shifts.find((s) => s.userId === userId) : undefined;
    const own = staff.find((m) => m.id === userId)?.positionId;
    return { userId, dayIso, positionId: positionId ?? own ?? known?.positionId, start: known ? formatTime(known.startTime) : lastTimes.start, end: known ? formatTime(known.endTime) : lastTimes.end };
  }

  // Satır başındaki artı: kişinin bugünden sonraki ilk boş günü, yoksa haftanın herhangi bir boş günü.
  function openAdd(userId: string | null, dayIso: string | null) {
    const empty = days.filter((d) => !shifts.some((s) => s.userId === userId && shiftDay(s.startTime) === d.iso));
    const free = empty.find((d) => d.iso >= todayStr) ?? empty[0];
    setAdding({ userId, dayIso: dayIso ?? free?.iso ?? days[0].iso });
  }

  // Kart, tablo ve telefonda ortak. row null ise kart açık vardiyalar satırındadır.
  const renderCard = (movable: boolean) => {
    const Face = movable ? ShiftCard : ShiftBlock;
    return function ShiftButton(s: ShiftDto, row: GridRow | null) {
      const law = issuesByShift.get(s.id);
      const off = s.userId && dayOffLabel(timeOff, availabilities, s.userId, shiftDay(s.startTime), s);
      const messages = off || law ? [...(off ? [off.full] : []), ...(law ?? [])] : undefined;
      const cover = covers.find((c) => c.shiftId === s.id);
      const elsewhere = row && staff.some((m) => m.id === s.userId && m.positionId && m.positionId !== s.positionId) ? s.positionName : undefined;
      const open = () => setEditing(s);
      const label = [
        row?.name ?? "Açık vardiya",
        formatDayLong(s.startTime),
        `${formatTime(s.startTime)}–${formatTime(s.endTime)}`,
        s.positionName,
        s.status === ShiftStatus.Draft && "Taslak",
        shiftNotes(s, cover),
        messages?.join(" "),
      ].filter(Boolean).join(", ");
      return (
        <button
          key={s.id}
          type="button"
          aria-label={`${label}. Düzenle`}
          title={messages?.join("\n")}
          {...(movable && savingId !== s.id ? handle(s, open) : { onClick: open })}
          className={cn(
            "block w-full select-none rounded-md transition-[opacity,scale] duration-150 [-webkit-touch-callout:none]",
            movable ? "cursor-grab active:cursor-grabbing" : "active:scale-[0.98] motion-reduce:active:scale-100",
            drag?.shift.id === s.id && !drag.copy && "opacity-35",
            savingId === s.id && "opacity-70",
            landedId === s.id && "animate-pop-in",
          )}
        >
          <Face
            shift={s}
            title={row ? (movable ? "" : row.name) : s.positionName}
            position={elsewhere}
            issues={messages}
            strict={strictCheck && law !== undefined}
            cover={cover}
            faded={draftFocus !== null && !(s.status === ShiftStatus.Draft && (draftFocus === "week" || draftFocus === shiftDay(s.startTime)))}
          />
        </button>
      );
    };
  };
  const offLabel = (userId: string, dayIso: string) => dayOffLabel(timeOff, availabilities, userId, dayIso);

  const canUndo = undoIds.length > 0;
  const undoButton = (
    <Button type="button" variant="secondary" size="sm" leftIcon={<Undo2 />} onClick={runUndo}>
      Geri al
    </Button>
  );
  const weekLabel = formatDayRange(weekStartIso, addDaysIso(weekStartIso, 6));
  const noTeam = grid.groups.length === 0;

  return (
    <>
      {/* Telefon: hafta ve ana eylem tek satır, gerisi üç noktada. Sayfanın adı alt çubukta zaten seçili. */}
      <header className="-mx-4 -mt-5 flex items-center justify-between gap-2 bg-surface px-4 pb-1 pt-2.5 sm:-mt-7 md:hidden">
        <h1 className="sr-only">Çizelge</h1>
        <div role="group" aria-label="Hafta" className="-ml-2.5 flex items-center">
          <ButtonLink href={hrefs.prev} variant="ghost" iconOnly aria-label="Önceki hafta"><ChevronLeft /></ButtonLink>
          <WeekPicker weekStartIso={weekStartIso} todayIso={todayStr} label={weekLabel} plain />
          <ButtonLink href={hrefs.next} variant="ghost" iconOnly aria-label="Sonraki hafta"><ChevronRight /></ButtonLink>
        </div>
        <div className="flex items-center gap-2">
          {draftCount > 0 && (
            <Button type="button" onClick={onPublishWeek} loading={publishing} aria-label={`Haftayı yayınla, ${draftCount} taslak`}>
              Yayınla
            </Button>
          )}
          <ActionMenu
            label="Çizelge işlemleri"
            items={[
              ...(days.some((d) => d.iso === todayStr) ? [] : [{ label: "Bu haftaya git", icon: <CalendarDays />, onSelect: () => router.push(hrefs.current) }]),
              ...(shifts.length > 0 ? [{ label: "Sonraki haftaya aktar", icon: <Copy />, onSelect: onCopyToNext }] : []),
              { label: "Şablonlar", icon: <LayoutTemplate />, onSelect: () => setTemplatesOpen(true) },
              ...(shifts.length > 0 ? [{ label: "Yazdır ya da paylaş", icon: <Printer />, onSelect: () => setSheetOpen(true) }] : []),
            ]}
          />
        </div>
      </header>

      <PageHeader
        className="max-md:hidden"
        title="Çizelge"
        description={<span className="hidden rail:inline">{branchName}</span>}
        actions={
          <>
            <PeriodNav label="Hafta">
              <ButtonLink href={hrefs.prev} variant="ghost" iconOnly aria-label="Önceki hafta" title="Önceki hafta">
                <ChevronLeft />
              </ButtonLink>
              <WeekPicker weekStartIso={weekStartIso} todayIso={todayStr} label={weekLabel} />
              <ButtonLink href={hrefs.next} variant="ghost" iconOnly aria-label="Sonraki hafta" title="Sonraki hafta">
                <ChevronRight />
              </ButtonLink>
            </PeriodNav>
            {!days.some((d) => d.iso === todayStr) && <ButtonLink href={hrefs.current} variant="secondary">Bu hafta</ButtonLink>}
            {shifts.length > 0 && (
              <IconButton type="button" variant="secondary" label="Yazdır ya da paylaş" onClick={() => setSheetOpen(true)}>
                <Printer />
              </IconButton>
            )}
            <Button type="button" variant="secondary" leftIcon={<LayoutTemplate />} onClick={() => setTemplatesOpen(true)}>
              Şablonlar
            </Button>
            {shifts.length > 0 && (
              <Button type="button" variant="secondary" leftIcon={<Copy />} loading={copyingNext} onClick={onCopyToNext}>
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

      <div className="space-y-4 max-md:pb-16">
        {shifts.length === 0 && (
          <Card className="flex max-md:mt-4 flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-heading text-ink">Bu hafta henüz boş</h2>
              <p className="mt-0.5 text-sm text-muted">
                {previousShifts.length
                  ? `Geçen haftada ${previousShifts.length} vardiya var. Kopyalayıp üzerinde oynayabilirsin.`
                  : "Bir gün seçip ilk vardiyayı ekle."}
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

        {noTeam && (
          <Card>
            <EmptyState
              icon={<Users />}
              title="Ekibin burada görünecek"
              description="Ekip sayfasından kişileri pozisyonlarıyla ekle. Herkes çizelgede kendi satırını alır."
              action={<ButtonLink href="/ekip" variant="secondary">Ekibe git</ButtonLink>}
            />
          </Card>
        )}

        <div ref={gridRef}>
          <WeekGrid
            grid={grid}
            days={days}
            drafts={drafts}
            draftFocus={draftFocus}
            onDraftFocus={setFocus}
            todayStr={todayStr}
            limitHours={overtime.thresholdHours}
            dragging={drag !== null}
            over={drag?.over ?? null}
            blocked={dropCheck?.blocked ?? false}
            offLabel={offLabel}
            renderCard={renderCard(true)}
            onAdd={openAdd}
          />
          <DayAgenda
            className="md:hidden"
            grid={grid}
            days={days}
            todayStr={todayStr}
            offLabel={offLabel}
            renderShift={renderCard(false)}
            drafts={drafts}
            draftFocus={draftFocus}
            onDraftFocus={setFocus}
            onAdd={(dayIso, preset) => setAdding({ userId: null, ...preset, dayIso })}
          />
        </div>

        <div className="space-y-2 empty:hidden">
          <CompliancePanel issues={issues} onWriteReason={(i) => setReasonFor(i)} />
          <TeamReadinessPanel skills={skills} documents={documents} />
          {shifts.length > 0 && <WeekSummary shifts={shifts} positions={positions} overtime={overtime} staff={staff} showCost={showCost} issues={issues} />}
        </div>
      </div>

      {(feedback || undo) && (
        // Yüzer: tablo aşağı kaymaz, sayfanın neresinde bırakılırsa bırakılsın görünür.
        <div className="fixed bottom-[calc(var(--bar)+0.75rem)] max-md:bottom-[calc(var(--bar)+5.25rem)] left-[calc(var(--side)+1rem)] right-4 z-40 mx-auto max-h-[45dvh] max-w-lg overflow-y-auto rounded-lg shadow-float">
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
              {feedback.type !== "error" && (showNextLink || canUndo || undo) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {showNextLink && (
                    <ButtonLink href={hrefs.next} variant="secondary" size="sm" rightIcon={<ChevronRight />}>
                      Sonraki haftaya git
                    </ButtonLink>
                  )}
                  {undo && undoButton}
                  {canUndo && (
                    <Button type="button" variant="secondary" size="sm" leftIcon={<Undo2 />} loading={undoing} onClick={onUndoFill}>
                      Geri al
                    </Button>
                  )}
                </div>
              )}
            </Alert>
          )}
          {!feedback && undo && (
            <Alert onDismiss={() => setUndo(null)}>
              <div className="flex items-center justify-between gap-3">
                {undo.text}
                {undoButton}
              </div>
            </Alert>
          )}
        </div>
      )}
      {drag &&
        createPortal(
          <div ref={overlayRef} aria-hidden="true" style={{ width: drag.width, transform: "translate3d(-999px, -999px, 0)" }} className="pointer-events-none fixed left-0 top-0 z-50 flex flex-col items-start data-end:items-end">
            <div className="self-stretch rounded-md shadow-float">
              <ShiftCard
                shift={drag.shift}
                title={drag.shift.userId ? undefined : drag.shift.positionName}
                position={drag.shift.userId ? drag.shift.positionName : undefined}
              />
            </div>
            {dragNote && (
              <p
                className={cn(
                  "mt-1.5 w-max max-w-64 rounded-md px-2 py-1 text-xs leading-4 shadow-float",
                  dropCheck?.blocked ? "bg-danger text-white" : "bg-primary text-on-primary",
                  atHome && "pointer-coarse:hidden",
                )}
              >
                {dragNote}
              </p>
            )}
          </div>,
          document.body,
        )}
      {(adding || editing) && (
        <ShiftModal
          key={editing?.id ?? "yeni"}
          shift={editing ?? undefined}
          lawNotes={editing ? issuesByShift.get(editing.id) : undefined}
          preset={addPreset(adding ?? { userId: null, dayIso: weekStartIso })}
          weekStartIso={weekStartIso}
          branchId={branchId}
          positions={positions}
          staff={staff}
          availabilities={availabilities}
          timeOff={timeOff}
          shifts={shifts}
          commonHistory={commonTimes}
          leavePeople={leavePeople}
          showBreakHint={showBreakHint}
          onClose={() => { setAdding(null); setEditing(null); }}
          onSaved={onSaved}
          onSavedDays={onSavedDays}
          onLeaveSaved={onLeaveSaved}
          onFindCover={editing ? () => { setCoverFor(editing); setEditing(null); } : undefined}
          onDelete={editing ? () => onDelete(editing) : undefined}
        />
      )}
      {coverFor && (
        <CoverModal
          shift={coverFor}
          onAssign={(userId, name) => { setCoverFor(null); void change(coverFor, { ...coverFor, userId }, name); }}
          onChanged={refreshCovers}
          onClose={() => setCoverFor(null)}
        />
      )}
      {sheetOpen && (
        <SheetModal
          shifts={shifts}
          staff={staff}
          positions={positions}
          days={days.map((d) => d.iso)}
          branchId={branchId}
          branchName={branchName}
          onClose={() => setSheetOpen(false)}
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
        <ReasonModal issue={reasonFor} onClose={() => setReasonFor(null)} onSubmit={onReason} />
      )}
      {publishOpen && (
        <PublishModal
          check={publishCheck({ shifts, staff, issues, skills, documents, availabilities, timeOff, today: todayStr })}
          branchName={branchName}
          weekStartIso={weekStartIso}
          leaveCheck={leaveCheck}
          checksFailed={checksFailed}
          onRetryChecks={onRetryChecks}
          weekLabel={weekLabel}
          onClose={() => setPublishOpen(false)}
          onPublish={onPublish}
        />
      )}
      {confirmDialog}
    </>
  );
}
