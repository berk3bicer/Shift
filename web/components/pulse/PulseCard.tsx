"use client";

import { useId, useState } from "react";
import { deletePulse, savePulse } from "@/lib/api-client";
import { formatDayLong, todayIso } from "@/lib/date";
import { cn } from "@/lib/cn";
import { PULSE_LABEL, SCORES, audienceText, skipPulse } from "@/lib/pulse";
import type { MyPulseDto } from "@/lib/types";
import { Alert, Button, Card, Checkbox, Field, Textarea } from "@/components/ui";
import Face from "./Face";

// Çıkıştan sonra tek soru. Zorunlu değil: "Şimdi değil" deyince bu vardiya için bir daha sorulmaz.
export default function PulseCard({ pulse }: { pulse: MyPulseDto }) {
  const id = useId();
  const [saved, setSaved] = useState(pulse.score);
  const [score, setScore] = useState(pulse.score);
  const [comment, setComment] = useState(pulse.comment ?? "");
  const [ownerOnly, setOwnerOnly] = useState(pulse.ownerOnly);
  const [editing, setEditing] = useState(pulse.score === null);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (hidden) return null;

  async function run(work: () => Promise<void>, done: () => void) {
    setBusy(true);
    setError(null);
    try {
      await work();
      done();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cevabın kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (score === null) return;
    run(() => savePulse({ timeClockId: pulse.timeClockId, score, comment: comment.trim() || null, ownerOnly }), () => {
      setSaved(score);
      setEditing(false);
    });
  };

  const remove = () =>
    run(() => deletePulse(pulse.timeClockId), () => {
      setSaved(null);
      setScore(null);
      setComment("");
      setOwnerOnly(false);
      setEditing(true);
    });

  const day = pulse.workDate === todayIso() ? "Bugünkü vardiyan" : `${formatDayLong(pulse.workDate)} vardiyan`;

  if (!editing && saved !== null)
    return (
      <Card>
        <div className="space-y-3 p-5" role="status">
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <div className="flex items-center gap-3">
            <Face score={saved} className="size-7" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">{PULSE_LABEL[saved]}</p>
              <p className="text-[13px] text-muted">{day} için cevabın kaydedildi.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="lg" onClick={() => setEditing(true)}>Değiştir</Button>
            <Button type="button" variant="ghost" size="lg" loading={busy} onClick={remove}>Cevabımı sil</Button>
          </div>
        </div>
      </Card>
    );

  return (
    <Card>
      <form onSubmit={save} className="space-y-4 p-5">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        <fieldset>
          <legend className="text-heading text-ink">{day} nasıl geçti?</legend>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {SCORES.map((s) => (
              <label
                key={s}
                className={cn(
                  "flex min-h-[4.5rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border px-1 text-center text-xs transition-colors",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                  score === s ? "border-ink bg-subtle font-medium text-ink" : "border-line text-muted hover:bg-subtle",
                )}
              >
                <input type="radio" name={`${id}-score`} value={s} checked={score === s} onChange={() => setScore(s)} className="sr-only" />
                <Face score={s} className="size-7" />
                {PULSE_LABEL[s]}
              </label>
            ))}
          </div>
        </fieldset>
        {score !== null && (
          <Field label="Eklemek istediğin bir şey var mı?" htmlFor={`${id}-comment`} optional>
            <Textarea
              id={`${id}-comment`}
              rows={2}
              maxLength={500}
              value={comment}
              placeholder={score <= 2 ? "Örn: Öğlen iki kişi kaldık, yetişemedik" : "Örn: Yeni düzen işimizi hızlandırdı"}
              onChange={(e) => setComment(e.target.value)}
            />
          </Field>
        )}
        {score !== null && pulse.managers.length > 0 && (
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
            <Checkbox checked={ownerOnly} onChange={(e) => setOwnerOnly(e.target.checked)} />
            Yalnız işletme sahibi görsün
          </label>
        )}
        <p className="text-[13px] text-muted">{audienceText(pulse, ownerOnly)}</p>
        <div className="flex gap-2">
          <Button type="submit" size="lg" loading={busy} disabled={score === null}>Gönder</Button>
          <Button
            type="button"
            size="lg"
            variant="ghost"
            onClick={() => {
              if (saved !== null) {
                setEditing(false);
                return;
              }
              skipPulse(pulse.timeClockId);
              setHidden(true);
            }}
          >
            {saved !== null ? "Vazgeç" : "Şimdi değil"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
