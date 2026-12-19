"use client";

import { useState } from "react";
import type { StaffDto, AvailabilityDto } from "@/lib/types";
import { useOptimisticList } from "@/lib/useOptimisticList";
import { deleteAvailability } from "@/lib/api-client";
import { CalendarX2, Plus, Trash2 } from "lucide-react";
import { Alert, Avatar, Badge, Button, Card, CardHeader, EmptyState, IconButton, PageHeader, Select, useConfirm } from "@/components/ui";
import { cn } from "@/lib/cn";
import AvailabilityModal from "./AvailabilityModal";

const DAY_LABELS = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
];

export default function AvailabilityBoard({
  initialAvailabilities,
  staff,
}: {
  initialAvailabilities: AvailabilityDto[];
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

  // Sort inside group by DayOfWeek, then StartTime
  Object.keys(grouped).forEach(uid => {
    grouped[uid].sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      return a.startTime.localeCompare(b.startTime);
    });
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

        {Object.keys(grouped).length === 0 ? (
          <EmptyState
            bordered
            icon={<CalendarX2 />}
            title="Kısıt yok"
            description="Bu personel için girilmiş bir müsaitlik kısıtı yok."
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
                        "flex items-center gap-4 px-5 py-3.5",
                        pendingId === av.id && "pointer-events-none opacity-60",
                      )}
                    >
                      <span className="w-24 shrink-0 text-sm font-medium text-ink">{DAY_LABELS[av.dayOfWeek]}</span>
                      <span className="w-28 shrink-0 text-sm tabular-nums text-ink">
                        {av.startTime.substring(0, 5)}–{av.endTime.substring(0, 5)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted">{av.reason ?? ""}</span>
                      <IconButton label="Sil" type="button" onClick={() => onDelete(av.id)}>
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
