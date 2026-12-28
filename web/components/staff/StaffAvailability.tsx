"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarX2 } from "lucide-react";
import { requestAvailability, withdrawAvailability } from "@/lib/api-client";
import { DAY_LABELS, WEEK, byWeekday, formatHoursOff } from "@/lib/availability";
import { cn } from "@/lib/cn";
import { AVAILABILITY_STATUS, metaOr } from "@/lib/status";
import { useReveal } from "@/lib/use-reveal";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, EmptyState, Field, Input } from "@/components/ui";
import { AvailabilityStatus, type AvailabilityDto } from "@/lib/types";

const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

// Personelin her hafta müsait olmadığı saatler. Talep yönetici onayına düşer; onaylanana kadar
// çizelgeyi etkilemez. Onaylı kaydı yalnız yönetici değiştirir.
export default function StaffAvailability({ items }: { items: AvailabilityDto[] }) {
  const router = useRouter();
  const [days, setDays] = useState<number[]>([]);
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("13:00");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const msgRef = useReveal(msg);

  async function run(key: string, fn: () => Promise<void>, okText: string) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: "ok", text: okText });
      return true;
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "İşlem tamamlanamadı." });
      return false;
    } finally {
      setBusy(null);
      router.refresh();
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (days.length === 0) return setMsg({ kind: "err", text: "En az bir gün seç." });
    if (!allDay && (!start || !end)) return setMsg({ kind: "err", text: "Başlangıç ve bitiş saatini gir." });
    if (!allDay && end <= start)
      return setMsg({ kind: "err", text: "Bitiş, başlangıçtan sonra olmalı. Gece yarısını geçiyorsa iki günü ayrı gir." });
    const ok = await run(
      "form",
      () =>
        requestAvailability({
          days,
          startTime: allDay ? "00:00" : start,
          endTime: allDay ? "23:59" : end,
          reason: reason.trim() || null,
        }),
      "Yöneticinin onayına gönderildi.",
    );
    if (ok) {
      setDays([]);
      setReason("");
    }
  }

  return (
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {msg && (
        <Alert className="panel:lg:col-span-full" ref={msgRef} tone={msg.kind === "ok" ? "success" : "danger"} onDismiss={() => setMsg(null)}>
          {msg.text}
        </Alert>
      )}

      <Card>
        <CardHeader title="Müsait olmadığın saatleri bildir" description="Her hafta tekrar eder. Yöneticin onaylayınca müsaitliğine yazılır." />
        <CardBody>
          <form onSubmit={onSubmit} className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Günler</legend>
              <div className="grid grid-cols-7 gap-1.5">
                {WEEK.map((d) => {
                  const on = days.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      aria-label={DAY_LABELS[d]}
                      onClick={() => setDays((cur) => (on ? cur.filter((x) => x !== d) : [...cur, d]))}
                      className={cn(
                        "h-11 rounded-lg border text-[13px] font-medium transition-colors",
                        on
                          ? "border-primary bg-primary text-on-primary"
                          : "border-line-strong bg-surface text-ink-soft hover:bg-subtle",
                      )}
                    >
                      {DAY_SHORT[d]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
              <Checkbox checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
              Tüm gün
            </label>

            {!allDay && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Başlangıç" htmlFor="sa-start">
                  <Input id="sa-start" type="time" controlSize="lg" value={start} onChange={(e) => setStart(e.target.value)} />
                </Field>
                <Field label="Bitiş" htmlFor="sa-end">
                  <Input id="sa-end" type="time" controlSize="lg" value={end} onChange={(e) => setEnd(e.target.value)} />
                </Field>
              </div>
            )}

            <Field label="Sebep" htmlFor="sa-reason" optional>
              <Input
                id="sa-reason"
                controlSize="lg"
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Örn: Okul, kurs"
              />
            </Field>

            <Button type="submit" size="lg" fullWidth loading={busy === "form"} disabled={busy !== null}>
              Onaya gönder
            </Button>
          </form>
        </CardBody>
      </Card>

      <section className="space-y-2">
        <h2 className="text-heading text-ink">Müsait olmadığın saatler</h2>
        {items.length === 0 ? (
          <EmptyState
            bordered
            compact
            icon={<CalendarX2 />}
            title="Kayıt yok"
            description="Bildirdiğin saatler ve yöneticinin kararı burada görünür."
          />
        ) : (
          <>
            <Card>
              <ul className="divide-y divide-line">
                {[...items].sort(byWeekday).map((a) => {
                  const status = metaOr(AVAILABILITY_STATUS, a.status);
                  const pending = a.status === AvailabilityStatus.Pending;
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{DAY_LABELS[a.dayOfWeek]}</p>
                        <p className="break-words text-[13px] tabular-nums text-muted">
                          {formatHoursOff(a)}
                          {a.reason ? ` · ${a.reason}` : ""}
                        </p>
                        <Badge tone={status.tone} className="mt-1.5">
                          {status.label}
                        </Badge>
                      </div>
                      {a.status !== AvailabilityStatus.Approved && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="lg"
                          loading={busy === a.id}
                          disabled={busy !== null}
                          onClick={() =>
                            run(a.id, () => withdrawAvailability(a.id), pending ? "Talebini geri çektin." : "Listeden kaldırıldı.")
                          }
                        >
                          {pending ? "Geri çek" : "Kaldır"}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
            {items.some((a) => a.status === AvailabilityStatus.Approved) && (
              <p className="text-[13px] text-muted">Onaylı saatleri değiştirmek için yöneticine söyle.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
