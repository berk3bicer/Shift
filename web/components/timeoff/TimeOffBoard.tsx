"use client";

import { useState } from "react";
import type { TimeOffRequestDto } from "@/lib/types";
import { TimeOffStatus } from "@/lib/types";
import { useOptimisticList } from "@/lib/useOptimisticList";
import { cancelTimeOff, decideTimeOffRequest, withdrawTimeOffRequest } from "@/lib/api-client";
import { TIME_OFF_STATUS, TIME_OFF_TYPE, metaOr } from "@/lib/status";
import { formatDayRange } from "@/lib/date";
import { Check, Palmtree, Plus, X } from "lucide-react";
import {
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
}: {
  initialRequests: TimeOffRequestDto[];
  canDecideOwn: boolean; // yalnız sahip kendi talebini sonuçlandırır
  currentUserId: string;
  currentUserName: string | null;
}) {
  const { items: requests, setItems: setRequests, feedback, setFeedback, pendingId, mutate } =
    useOptimisticList<TimeOffRequestDto>(initialRequests);
  const { confirm, confirmDialog } = useConfirm();

  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Filter>(TimeOffStatus.Pending);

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
          <Button type="button" leftIcon={<Plus />} onClick={() => setModalOpen(true)}>
            İzin talebi oluştur
          </Button>
        }
      >
        <SegmentedControl<Filter>
          label="Durum filtresi"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: TimeOffStatus.Pending, label: "Bekleyen", count: countOf(TimeOffStatus.Pending) },
            { value: TimeOffStatus.Approved, label: "Onaylanan" },
            { value: TimeOffStatus.Rejected, label: "Reddedilen" },
            { value: "all", label: "Tümü" },
          ]}
        />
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

        <Card className="overflow-hidden">
          {filteredRequests.length === 0 ? (
            <EmptyState
              icon={<Palmtree />}
              title="Talep yok"
              description="Bu filtrede izin talebi bulunmuyor."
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
                      <Avatar name={req.userFullName} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink max-sm:pr-24">{req.userFullName ?? "—"}</p>
                        <p className="text-[13px] text-muted">
                          {TIME_OFF_TYPE[req.type] ?? "İzin"} · {formatDayRange(req.startDate, req.endDate)} ·{" "}
                          <span className="tabular-nums">{days} gün</span>
                        </p>
                        {req.reason && <p className="mt-1 line-clamp-2 text-[13px] text-muted">{req.reason}</p>}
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
                            onClick={() => onDecide(req.id, "Approve")}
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
      </div>

      {modalOpen && (
        <TimeOffModal
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          onClose={() => setModalOpen(false)}
          onCreated={onCreated}
        />
      )}
      {confirmDialog}
    </>
  );
}
