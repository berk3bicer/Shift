"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { createTimeOffRequest } from "@/lib/api-client";
import { formatDayRange } from "@/lib/date";
import { TIME_OFF_STATUS, TIME_OFF_TYPE, metaOr } from "@/lib/status";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Select, Textarea } from "@/components/ui";
import { TimeOffType, type TimeOffRequestDto } from "@/lib/types";

// Personel izin ekranı — yeni talep + kendi geçmişi. Backend uçları HAZIR
// (POST /timeoffrequests + GET /mine); bu tamamen FE-only bir bağlama.
export default function StaffTimeOff({
  userId,
  initialRequests,
}: {
  userId: string;
  initialRequests: TimeOffRequestDto[];
}) {
  const router = useRouter();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [type, setType] = useState<number>(TimeOffType.Annual);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!startDate || !endDate) {
      setError("Başlangıç ve bitiş tarihi gerekli.");
      return;
    }
    if (endDate < startDate) {
      setError("Bitiş, başlangıçtan önce olamaz.");
      return;
    }
    setLoading(true);
    try {
      await createTimeOffRequest({ userId, startDate, endDate, type, note: note || null });
      setStartDate("");
      setEndDate("");
      setNote("");
      setType(TimeOffType.Annual);
      router.refresh(); // geçmişi DB'den tazele (kalıcılık kaynağı)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Talep oluşturulamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Yeni izin talebi" />
        <CardBody>
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Tür" htmlFor="to-type">
              <Select
                id="to-type"
                controlSize="lg"
                value={type}
                onChange={(e) => setType(Number(e.target.value))}
              >
                {Object.entries(TIME_OFF_TYPE).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Başlangıç" htmlFor="to-start">
                <Input
                  id="to-start"
                  type="date"
                  name="startDate"
                  controlSize="lg"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field label="Bitiş" htmlFor="to-end">
                <Input
                  id="to-end"
                  type="date"
                  name="endDate"
                  controlSize="lg"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Gerekçe" htmlFor="to-note" optional>
              <Textarea
                id="to-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Kısa bir not ekleyebilirsin."
              />
            </Field>
            <Button type="submit" size="lg" fullWidth loading={loading}>
              Talep gönder
            </Button>
          </form>
        </CardBody>
      </Card>

      <section className="space-y-2">
        <h2 className="text-heading text-ink">Geçmiş talepler</h2>
        {initialRequests.length === 0 ? (
          <EmptyState bordered compact icon={<CalendarPlus />} title="Henüz talep yok" description="Oluşturduğun izin talepleri burada görünür." />
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {initialRequests.map((r) => {
                const status = metaOr(TIME_OFF_STATUS, r.status);
                return (
                  <li key={r.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-ink">{formatDayRange(r.startDate, r.endDate)}</span>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {TIME_OFF_TYPE[r.type] ?? "İzin"}
                      {r.reason ? ` · ${r.reason}` : ""}
                    </p>
                    {r.decisionNote && <p className="mt-1 text-xs text-faint">Yönetici notu: {r.decisionNote}</p>}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
