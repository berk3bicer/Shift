"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { LeaveBalanceDto, TimeOffRequestDto } from "@/lib/types";
import { TimeOffStatus, TimeOffType } from "@/lib/types";
import { formatNumber } from "@/lib/format";
import { useOptimisticList } from "@/lib/useOptimisticList";
import { cancelTimeOff, decideTimeOffRequest, withdrawTimeOffRequest } from "@/lib/api-client";
import { TIME_OFF_STATUS, TIME_OFF_TYPE, metaOr } from "@/lib/status";
import { formatDayRange, formatDayShort } from "@/lib/date";
import { CalendarPlus, Check, Palmtree, Plus, X } from "lucide-react";
import {
  ActionMenu,
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SegmentedControl,
  useConfirm,
} from "@/components/ui";
import TimeOffModal from "./TimeOffModal";
import LeaveDecision from "./LeaveDecision";
import ApproveLeaveModal from "./ApproveLeaveModal";
import RecordLeaveModal from "./RecordLeaveModal";
import type { LeavePerson } from "@/lib/roles";
import LeaveBalances from "./LeaveBalances";

type Filter = TimeOffStatus | "all";

// Başlangıç-bitiş arası gün sayısı (iki uç dahil).
function dayCount(startIso: string, endIso: string): number {
  const s = Date.parse(startIso.slice(0, 10) + "T00:00:00Z");
  const e = Date.parse(endIso.slice(0, 10) + "T00:00:00Z");
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

export default function TimeOffBoard({
  initialRequests,
  canDecideOwn,
  currentUserId,
  currentUserName,
  balances,
  people,
  initialView,
}: {
  initialRequests: TimeOffRequestDto[];
  canDecideOwn: boolean; // yalnız sahip kendi talebini sonuçlandırır
  currentUserId: string;
  currentUserName: string | null;
  balances: LeaveBalanceDto[] | null; // alınamadıysa null
  people: LeavePerson[]; // adına izin işleyebildiklerim
  initialView: "requests" | "balance";
}) {
  const router = useRouter();
  const { items: requests, setItems: setRequests, feedback, setFeedback, pendingId, mutate } =
    useOptimisticList<TimeOffRequestDto>(initialRequests);
  const { confirm, confirmDialog } = useConfirm();

  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Filter>(TimeOffStatus.Pending);
  const [view, setView] = useState(initialView);
  const [approving, setApproving] = useState<TimeOffRequestDto | null>(null);
  const [recording, setRecording] = useState(false);
  // Sunucudan yeni liste gelince onu al (izin işlendikten sonra ve sayfa tazelenince).
  const [seenInitial, setSeenInitial] = useState(initialRequests);
  if (seenInitial !== initialRequests) {
    setSeenInitial(initialRequests);
    setRequests(initialRequests);
  }

  function changeView(next: "requests" | "balance") {
    setView(next);
    window.history.replaceState(null, "", next === "balance" ? "/timeoff?g=bakiye" : "/timeoff");
  }

  function onApproved(req: TimeOffRequestDto, deductedDays: number | undefined) {
    setRequests((cur) => cur.map((r) => (r.id === req.id ? { ...r, status: TimeOffStatus.Approved, deductedDays } : r)));
    setApproving(null);
    setFeedback({ type: "success", text: `${req.userFullName ?? "Personel"} için izin onaylandı.` });
    router.refresh();
  }

  function onCreated(req: TimeOffRequestDto) {
    setRequests((cur) => [req, ...cur]);
    setModalOpen(false);
  }

  function onDecide(id: string, decision: "Approve" | "Reject") {
    const targetStatus = decision === "Approve" ? TimeOffStatus.Approved : TimeOffStatus.Rejected;
    mutate({
      id,
      optimistic: (items) => items.map(r => r.id === id ? { ...r, status: targetStatus } : r),
      run: () => decideTimeOffRequest(id, decision),
    });
  }

  async function onReject(req: TimeOffRequestDto) {
    const ok = await confirm({
      title: "Talep reddedilsin mi?",
      description: `${req.userFullName ?? "Personel"} için ${formatDayRange(req.startDate, req.endDate)} izin talebi reddedilir.`,
      confirmLabel: "Reddet",
      tone: "danger",
    });
    if (ok) onDecide(req.id, "Reject");
  }

  // Onaylı izin (yönetici) ya da kendi bekleyen talebim: ikisi de "İptal edildi" olur.
  async function onCancel(req: TimeOffRequestDto) {
    const pending = req.status === TimeOffStatus.Pending;
    const days = formatDayRange(req.startDate, req.endDate);
    const ok = await confirm({
      title: pending ? "Talebini geri çekiyor musun?" : "İzin iptal edilsin mi?",
      description: pending
        ? `${days} izin talebin kapanır.`
        : `${req.userFullName ?? "Personel"} ${days} için artık izinli görünmez.${req.userId === currentUserId ? "" : " Kendisine bildirim gider."}`,
      confirmLabel: pending ? "Geri çek" : "İzni iptal et",
      cancelLabel: "Vazgeç",
      tone: "danger",
    });
    if (!ok) return;
    mutate({
      id: req.id,
      optimistic: (items) => items.map((r) => (r.id === req.id ? { ...r, status: TimeOffStatus.Cancelled } : r)),
      run: () => (pending ? withdrawTimeOffRequest(req.id) : cancelTimeOff(req.id)),
    });
  }

  const countOf = (s: TimeOffStatus) => requests.filter((r) => r.status === s).length;

  // Başlangıç tarihine göre artan
  const filteredRequests = requests
    .filter((r) => activeTab === "all" || r.status === activeTab)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  return (
    <>
      <PageHeader
        title="İzinler"
        description="Ekibin izin taleplerini incele ve yanıtla."
        actions={
          <>
            <Button type="button" variant={people.length > 0 ? "secondary" : "primary"} className={people.length > 0 ? "max-sm:hidden!" : undefined} leftIcon={<Plus />} onClick={() => setModalOpen(true)}>
              İzin talebi oluştur
            </Button>
            {people.length > 0 && (
              <>
                <Button type="button" leftIcon={<CalendarPlus />} onClick={() => setRecording(true)}>
                  İzin işle
                </Button>
                <div className="sm:hidden">
                  <ActionMenu label="Diğer işlemler" items={[{ label: "İzin talebi oluştur", icon: <Plus />, onSelect: () => setModalOpen(true) }]} />
                </div>
              </>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl<"requests" | "balance">
          label="Görünüm"
          value={view}
          onChange={changeView}
          options={[
            { value: "requests", label: "Talepler" },
            { value: "balance", label: "Kalan izin" },
          ]}
        />
        {view === "requests" && <SegmentedControl<Filter>
          label="Durum filtresi"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: TimeOffStatus.Pending, label: "Bekleyen", count: countOf(TimeOffStatus.Pending) },
            { value: TimeOffStatus.Approved, label: "Onaylanan" },
            { value: TimeOffStatus.Rejected, label: "Reddedilen" },
            { value: "all", label: "Tümü" },
          ]}
        />}
        </div>
      </PageHeader>

      <div className="space-y-6">
        {feedback && (
          <Alert
            tone={feedback.type === "error" ? "danger" : feedback.type === "success" ? "success" : "warning"}
            title={feedback.type === "error" ? "İşlem geri alındı" : feedback.type === "warning" ? "Uyarı" : undefined}
            onDismiss={() => setFeedback(null)}
          >
            {feedback.text}
          </Alert>
        )}

        {view === "balance" ? (
          balances ? <LeaveBalances rows={balances} /> : <Alert tone="danger">Kalan izinler alınamadı. Sayfayı yenile.</Alert>
        ) : (
        <Card className="overflow-hidden">
          {filteredRequests.length === 0 ? (
            <EmptyState
              icon={<Palmtree />}
              title="Talep yok"
              description="Personel uygulamadan izin isteyince burada görünür. Sözlü istenen izni “İzin işle” ile sen de yazabilirsin."
            />
          ) : (
            <ul className="divide-y divide-line">
              {filteredRequests.map((req) => {
                const status = metaOr(TIME_OFF_STATUS, req.status);
                const days = dayCount(req.startDate, req.endDate);
                return (
                  <li
                    key={req.id}
                    className={`relative flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5 sm:py-3.5 ${
                      pendingId === req.id ? "pointer-events-none opacity-60" : ""
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {/* Başlangıç günü; tarih satırda da yazıyor. */}
                      <div aria-hidden="true" className="w-12 shrink-0 rounded-lg bg-accent-soft py-1 text-center">
                        <p className="text-xs text-accent-ink">{formatDayShort(req.startDate).split(" ")[1]}</p>
                        <p className="text-lg font-semibold leading-6 tabular-nums text-ink">{Number(req.startDate.slice(8, 10))}</p>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 max-sm:pr-24">
                          <Avatar name={req.userFullName} size="sm" />
                          <p className="truncate text-sm font-medium text-ink">{req.userFullName ?? "—"}</p>
                        </div>
                        <p className="text-[13px] text-muted">
                          {TIME_OFF_TYPE[req.type] ?? "İzin"} · {formatDayRange(req.startDate, req.endDate)} ·{" "}
                          <span className="tabular-nums">
                            {req.deductedDays != null && req.status === TimeOffStatus.Approved && req.deductedDays !== days
                              ? `${days} gün, izinden ${formatNumber(req.deductedDays)} gün düştü`
                              : `${days} gün`}
                          </span>
                        </p>
                        {req.reason && <p className="mt-1 line-clamp-2 text-[13px] text-muted">{req.reason}</p>}
                        {req.status === TimeOffStatus.Pending && req.type === TimeOffType.Annual && <LeaveDecision request={req} />}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:*:[button]:flex-1">
                      <span className="max-sm:absolute max-sm:right-4 max-sm:top-4"><Badge tone={status.tone} dot>{status.label}</Badge></span>
                      {req.status === TimeOffStatus.Pending && !canDecideOwn && req.userId === currentUserId && (
                        <>
                          <span className="text-xs text-muted">İşletme sahibi karar verecek</span>
                          <Button type="button" variant="ghost" size="sm" onClick={() => onCancel(req)}>
                            Geri çek
                          </Button>
                        </>
                      )}
                      {req.status === TimeOffStatus.Approved && (canDecideOwn || req.userId !== currentUserId) && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => onCancel(req)}>
                          İptal et
                        </Button>
                      )}
                      {req.status === TimeOffStatus.Pending && (canDecideOwn || req.userId !== currentUserId) && (
                        <>
                          <Button
                            type="button"
                            variant="danger-soft"
                            size="sm"
                            leftIcon={<X />}
                            onClick={() => onReject(req)}
                          >
                            Reddet
                          </Button>
                          <Button
                            type="button"
                            variant="success"
                            size="sm"
                            leftIcon={<Check />}
                            onClick={() => (req.type === TimeOffType.Annual ? setApproving(req) : onDecide(req.id, "Approve"))}
                          >
                            Onayla
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        )}
      </div>

      {modalOpen && (
        <TimeOffModal
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onClose={() => setModalOpen(false)}
          onCreated={onCreated}
        />
      )}
      {approving && <ApproveLeaveModal request={approving} onClose={() => setApproving(null)} onApproved={(d) => onApproved(approving, d)} />}
      {recording && (
        <RecordLeaveModal
          people={people}
          onClose={() => setRecording(false)}
          onSaved={({ name }) => {
            setRecording(false);
            setFeedback({ type: "success", text: `${name} için izin işlendi.` });
            router.refresh();
          }}
        />
      )}
      {confirmDialog}
    </>
  );
}
