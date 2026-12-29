"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { createTimeOffRequest, fetchTimeOffPreview, withdrawTimeOffRequest } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { daysText, onDay } from "@/lib/month-end";
import { formatDayRange } from "@/lib/date";
import { TIME_OFF_STATUS, TIME_OFF_TYPE, metaOr } from "@/lib/status";
import { useReveal } from "@/lib/use-reveal";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, SegmentedControl, Textarea } from "@/components/ui";
import { TimeOffStatus, TimeOffType, type MyLeaveDto, type TimeOffPreviewDto, type TimeOffRequestDto } from "@/lib/types";
import { usePilot } from "@/components/shell/PilotContext";

// Başlık zaten "izin" dediği için seçeneklerde kelime yinelenmez: Yıllık, Ücretsiz, Hastalık, Mazeret.
const TYPES = Object.entries(TIME_OFF_TYPE).map(([value, label]) => ({ value: Number(value), label: label.split(" ")[0] }));

// Personel izin ekranı — yeni talep + kendi geçmişi. Backend uçları HAZIR
// (POST /timeoffrequests + GET /mine); bu tamamen FE-only bir bağlama.
export default function StaffTimeOff({
  userId,
  initialRequests,
  leave,
}: {
  userId: string;
  initialRequests: TimeOffRequestDto[];
  leave: MyLeaveDto | null;
}) {
  const pilot = usePilot();
  const router = useRouter();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [type, setType] = useState<number>(TimeOffType.Annual);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const msgRef = useReveal(msg);
  const [loading, setLoading] = useState(false);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; data: TimeOffPreviewDto } | null>(null);
  const previewKey = `${startDate}|${endDate}`;
  const previewable = type === TimeOffType.Annual && !!startDate && !!endDate && endDate >= startDate;

  useEffect(() => {
    if (!previewable) return;
    let stale = false;
    // Önizleme yardımcıdır: alınamazsa satır çıkmaz, talep yine gönderilir.
    fetchTimeOffPreview({ startDate, endDate, type: TimeOffType.Annual })
      .then((data) => { if (!stale) setPreview({ key: `${startDate}|${endDate}`, data }); })
      .catch(() => undefined);
    return () => { stale = true; };
  }, [previewable, startDate, endDate]);

  const counted = previewable && preview?.key === previewKey ? preview.data : null;

  async function onWithdraw(id: string) {
    setListError(null);
    setWithdrawing(id);
    try {
      await withdrawTimeOffRequest(id);
      router.refresh();
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Talep geri çekilemedi.");
    } finally {
      setWithdrawing(null);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!startDate || !endDate) {
      setMsg({ ok: false, text: "Başlangıç ve bitiş tarihi gerekli." });
      return;
    }
    if (endDate < startDate) {
      setMsg({ ok: false, text: "Bitiş, başlangıçtan önce olamaz." });
      return;
    }
    setLoading(true);
    try {
      await createTimeOffRequest({ userId, startDate, endDate, type, note: note || null });
      setStartDate("");
      setEndDate("");
      setNote("");
      setType(TimeOffType.Annual);
      setMsg({ ok: true, text: "Talebin yöneticiye gitti. Karar verilince bildirim alırsın." });
      router.refresh(); // geçmişi DB'den tazele (kalıcılık kaynağı)
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Talep oluşturulamadı." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {leave && leave.hasSetup && leave.remaining !== null && (
        <Card>
          <CardBody>
            <p className="text-[13px] text-muted">Kalan yıllık iznin</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-ink">{daysText(leave.remaining)}</p>
            {leave.nextDate && leave.nextDays !== null && (
              <p className="mt-1 text-[13px] text-muted">{onDay(leave.nextDate)} {leave.nextDays} gün eklenir.</p>
            )}
            {leave.planned > 0 && <p className="text-[13px] text-muted">{formatNumber(leave.planned)} günün planlandı.</p>}
          </CardBody>
        </Card>
      )}
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      <Card>
        <CardHeader title="Yeni izin talebi" />
        <CardBody>
          <form onSubmit={onSubmit} className="space-y-4">
            {msg && <Alert ref={msgRef} tone={msg.ok ? "success" : "danger"} onDismiss={() => setMsg(null)}>{msg.text}</Alert>}
            <SegmentedControl<number>
              label="İzin türü"
              className="w-full"
              value={type}
              onChange={setType}
              options={pilot ? TYPES.filter((t) => t.value !== TimeOffType.Sick) : TYPES}
            />
            <div className="grid grid-cols-2 gap-3 max-[359px]:grid-cols-1">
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
            {counted && (
              <p aria-live="polite" className={counted.remainingAfter !== null && counted.remainingAfter < 0 ? "text-[13px] tabular-nums text-warning-ink" : "text-[13px] tabular-nums text-ink-soft"}>
                {counted.remainingAfter === null
                  ? `${daysText(counted.days)} düşer.`
                  : counted.remainingAfter < 0
                    ? `${daysText(counted.days)} düşer, ${formatNumber(-counted.remainingAfter)} günün eksik kalır.`
                    : counted.remainingAfter === 0
                      ? `${daysText(counted.days)} düşer, kalan iznin biter.`
                      : `${daysText(counted.days)} düşer, ${formatNumber(counted.remainingAfter)} günün kalır.`}
              </p>
            )}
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
        <h2 className="text-heading text-ink">Taleplerim</h2>
        {listError && <Alert tone="danger">{listError}</Alert>}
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
                    {r.status === TimeOffStatus.Pending && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        className="mt-3"
                        loading={withdrawing === r.id}
                        disabled={withdrawing !== null}
                        onClick={() => onWithdraw(r.id)}
                      >
                        Geri çek
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {initialRequests.some((r) => r.status === TimeOffStatus.Approved) && (
          <p className="text-[13px] text-muted">Onaylanan izni iptal etmek için yöneticine söyle.</p>
        )}
      </section>
    </div>
    </div>
  );
}
