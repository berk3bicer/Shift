"use client";

import { useState } from "react";
import { AvailabilityStatus, type StaffDto, type AvailabilityDto, type PendingAvailabilityDto } from "@/lib/types";
import { DAY_LABELS, byWeekday, formatHoursOff } from "@/lib/availability";
import { useOptimisticList } from "@/lib/useOptimisticList";
import { deleteAvailability } from "@/lib/api-client";
import { CalendarX2, Plus, Trash2 } from "lucide-react";
import { Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, IconButton, PageHeader, Select, useConfirm } from "@/components/ui";
import { cn } from "@/lib/cn";
import AvailabilityModal from "./AvailabilityModal";
import AvailabilityRequests from "./AvailabilityRequests";

export default function AvailabilityBoard({
  initialAvailabilities,
  requests,
  staff,
}: {
  initialAvailabilities: AvailabilityDto[];
  requests: PendingAvailabilityDto[]; // personelin bildirdiği, onay bekleyen
  staff: StaffDto[];
}) {
  const { items: availabilities, setItems: setAvailabilities, feedback, setFeedback, pendingId, mutate } =
    useOptimisticList<AvailabilityDto>(initialAvailabilities);
  
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<string>("all");
  const { confirm, confirmDialog } = useConfirm();

  function onCreated(av: AvailabilityDto) {
    setAvailabilities((cur) => [av, ...cur]);
    setModalOpen(false);
  }

  async function onDelete(id: string) {
    const ok = await confirm({
      title: "Kısıt silinsin mi?",
      description: "Bu müsaitlik kısıtı silinecek.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    mutate({
      id,
      optimistic: (items) => items.filter((a) => a.id !== id),
      run: () => deleteAvailability(id),
    });
  }

  // Filter & Group by Staff
  const filtered = selectedStaff === "all" 
    ? availabilities 
    : availabilities.filter(a => a.userId === selectedStaff);

  // Group by userId to show sections per employee
  const grouped = filtered.reduce((acc, av) => {
    if (!acc[av.userId]) acc[av.userId] = [];
    acc[av.userId].push(av);
    return acc;
  }, {} as Record<string, AvailabilityDto[]>);

  Object.keys(grouped).forEach(uid => {
    grouped[uid].sort(byWeekday);
  });

  return (
    <>
      <PageHeader
        title="Müsaitlik"
        description="Ekibin düzenli müsait olmadığı saatleri (okul, kurs vb.) yönet."
        actions={
          <>
            <Select
              aria-label="Personel filtresi"
              wrapperClassName="w-48"
              value={selectedStaff}
              onChange={(e) => setSelectedStaff(e.target.value)}
            >
              <option value="all">Tüm personel</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </Select>
            <Button type="button" leftIcon={<Plus />} onClick={() => setModalOpen(true)}>
              Müsaitlik ekle
            </Button>
          </>
        }
      />

      <div className="space-y-6">
        {feedback && (
          <Alert
            tone={feedback.type === "error" ? "danger" : feedback.type}
            title={feedback.type === "error" ? "İşlem geri alındı" : feedback.type === "warning" ? "Uyarı" : undefined}
            onDismiss={() => setFeedback(null)}
          >
            {feedback.text}
          </Alert>
        )}

        <AvailabilityRequests
          requests={selectedStaff === "all" ? requests : requests.filter((r) => r.userId === selectedStaff)}
          onApproved={(items) =>
            setAvailabilities((cur) => [...items.map((r) => ({ ...r, status: AvailabilityStatus.Approved })), ...cur])
          }
        />

        {Object.keys(grouped).length === 0 ? (
          <EmptyState
            bordered
            icon={<CalendarX2 />}
            title="Kısıt yok"
            description="Onaylı bir müsaitlik kısıtı yok. Personel kendi ekranından da bildirebilir."
          />
        ) : (
          Object.entries(grouped).map(([userId, userAvails]) => {
            const member = staff.find((s) => s.id === userId);
            if (!member) return null;

            return (
              <Card key={userId} className="overflow-hidden">
                <CardHeader
                  divider
                  title={
                    <span className="flex items-center gap-2.5">
                      <Avatar name={member.fullName} size="sm" />
                      {member.fullName}
                    </span>
                  }
                  actions={<Badge>{userAvails.length} kısıt</Badge>}
                />
                <ul className="divide-y divide-line">
                  {userAvails.map((av) => (
                    <li
                      key={av.id}
                      className={cn(
                        "flex items-center gap-x-4 px-5 py-3.5 max-sm:flex-wrap",
                        pendingId === av.id && "pointer-events-none opacity-60",
                      )}
                    >
                      <span className="w-24 shrink-0 text-sm font-medium text-ink">{DAY_LABELS[av.dayOfWeek]}</span>
                      <span className="w-28 shrink-0 text-sm tabular-nums text-ink">
                        {formatHoursOff(av)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted max-sm:order-last max-sm:basis-full">{av.reason ?? ""}</span>
                      <IconButton label="Sil" type="button" className="max-sm:ml-auto" onClick={() => onDelete(av.id)}>
                        <Trash2 />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })
        )}
      </div>

      {modalOpen && (
        <AvailabilityModal staff={staff} onClose={() => setModalOpen(false)} onCreated={onCreated} />
      )}
      {confirmDialog}
    </>
  );
}
