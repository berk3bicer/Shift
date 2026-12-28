"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, respondTimesheet } from "@/lib/api-client";
import { formatDayShort, formatWeekdayShort } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { monthName } from "@/lib/pay";
import { Alert, Button, Card, CardBody, Field, Select, Textarea } from "@/components/ui";

// Ay bitince gelen soru: saatlerin doğru mu? Yanıt verilince tik çizilir, kart kapanır.
export default function TimesheetConfirm({
  approvalId,
  month,
  totalHours,
  days,
  shownBelow,
}: {
  approvalId: string;
  month: string; // yyyy-MM
  totalHours: number;
  days: { day: string; paidMinutes: number }[];
  /** Sayfada bu ayın dökümü açık mı; değilse kart oraya götürür. */
  shownBelow: boolean;
}) {
  const router = useRouter();
  const [wrong, setWrong] = useState(false);
  const [day, setDay] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [gone, setGone] = useState(false);

  async function answer(approve: boolean) {
    if (busy || done) return;
    if (!approve && !note.trim()) return setError("Neyin yanlış olduğunu yaz.");
    setBusy(approve ? "yes" : "no");
    setError(null);
    try {
      await respondTimesheet(approvalId, approve ? { approve } : { approve, note: note.trim(), day: day || undefined });
      setDone(approve ? "Onayladın, teşekkürler." : "İtirazın yöneticine gitti.");
      setTimeout(() => setClosing(true), 1400);
      setTimeout(() => { setGone(true); router.refresh(); }, 1700);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Yanıtın gönderilemedi.");
      setBusy(null);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void answer(false);
  }

  if (gone) return null;

  return (
    <div className="ui-collapse" data-closing={closing}>
      <div className="min-h-0 overflow-hidden">
        <Card>
          <CardBody className="space-y-3">
            {done ? (
              <p role="status" className="flex items-center gap-2 py-2 font-medium text-ink">
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-5 text-success">
                  <path d="M3 8.5 6.5 12 13 4.5" pathLength="1" className="ui-draw" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {done}
              </p>
            ) : (
              <>
                <div>
                  <h2 className="text-heading text-ink">{monthName(month, "")} saatlerin doğru mu?</h2>
                  <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-ink">{formatDuration(Math.round(totalHours * 60))}</p>
                  {shownBelow ? (
                    <p className="text-[13px] text-muted">Gün gün dökümü aşağıda.</p>
                  ) : (
                    <Link href={`/today/hours?month=${month}`} className="inline-flex min-h-11 items-center text-[13px] font-medium text-ink underline decoration-line-strong underline-offset-4">
                      Gün gün dökümünü aç
                    </Link>
                  )}
                </div>
                {error && <Alert tone="danger">{error}</Alert>}
                {wrong ? (
                  <form onSubmit={submit} noValidate className="space-y-3">
                    <Field label="Hangi gün" htmlFor="dispute-day" optional>
                      <Select id="dispute-day" controlSize="lg" value={day} onChange={(e) => setDay(e.target.value)}>
                        <option value="">Gün seçmeden gönder</option>
                        {days.map((d) => (
                          <option key={d.day} value={d.day}>
                            {formatDayShort(d.day)} {formatWeekdayShort(d.day)}, {formatDuration(d.paidMinutes)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Ne yanlış" htmlFor="dispute-note">
                      <Textarea id="dispute-note" autoFocus rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Button type="button" variant="secondary" size="lg" onClick={() => { setWrong(false); setError(null); }} disabled={busy !== null}>Vazgeç</Button>
                      <Button type="submit" size="lg" loading={busy === "no"}>Gönder</Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-2 panel:flex-row">
                    <Button type="button" variant="success" size="lg" loading={busy === "yes"} disabled={busy !== null} onClick={() => answer(true)}>Doğru, onaylıyorum</Button>
                    <Button type="button" variant="secondary" size="lg" disabled={busy !== null} onClick={() => setWrong(true)}>Yanlışlık var</Button>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
