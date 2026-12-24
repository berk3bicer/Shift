"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Hourglass, LogIn, LogOut, Pencil } from "lucide-react";
import { ApiClientError, decideClockRequest } from "@/lib/api-client";
import { againstShift } from "@/lib/clock-source";
import { cn } from "@/lib/cn";
import { formatDayShort, formatTime, todayIso } from "@/lib/date";
import type { TimeClockDto } from "@/lib/types";
import { Alert, Avatar, Badge, Button, Card, CardHeader, Field, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

type Side = { leaving: boolean; at: string; planned: string | null };

// Karar bekleyen saatler: giriş, çıkış ya da ikisi birden.
function sides(c: TimeClockDto): Side[] {
  const list: Side[] = [];
  if (c.checkInPending) list.push({ leaving: false, at: c.checkInTime, planned: c.scheduledStart });
  if (c.checkOutPending && c.checkOutTime) list.push({ leaving: true, at: c.checkOutTime, planned: c.scheduledEnd });
  return list;
}

const what = (c: TimeClockDto) => sides(c).map((s) => `${formatTime(s.at)} ${s.leaving ? "çıkışı" : "girişi"}`).join(" ve ");
// Girişi onaylanan kaydın sonradan çıkışı da onaya düşebilir: o yeni bir istektir.
const keyOf = (c: TimeClockDto) => `${c.id}-${c.checkInPending}-${c.checkOutPending}`;

type Settled = { clock: TimeClockDto; rejected: boolean; step: "told" | "closing" | "gone" };

// Kod okutulmadan yapılan giriş ve çıkışlar: onayla, saati düzelt ya da (giriş için) reddet.
// Karar verilene kadar saatler sayılır ama bordro dönemi kapanmaz. Sonuçlanan satır ne olduğunu
// söyler, sonra kapanır; son satır da kapanınca kart kalkar.
export default function ClockRequests({ requests, onCorrect }: { requests: TimeClockDto[]; onCorrect: (c: TimeClockDto) => void }) {
  const router = useRouter();
  const [settled, setSettled] = useState<Record<string, Settled>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<TimeClockDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const waiting = requests.filter((c) => !settled[keyOf(c)]);
  const leaving = Object.values(settled).filter((s) => s.step !== "gone");
  const rows = [...waiting, ...leaving.map((s) => s.clock)].sort((a, b) => b.checkInTime.localeCompare(a.checkInTime));
  if (rows.length === 0) return null;

  function settle(clock: TimeClockDto, rejected: boolean) {
    const move = (step: Settled["step"]) => setSettled((all) => ({ ...all, [keyOf(clock)]: { clock, rejected, step } }));
    move("told");
    setTimeout(() => move("closing"), 1500);
    setTimeout(() => move("gone"), 1750);
    router.refresh();
  }

  async function approve(c: TimeClockDto) {
    setError(null);
    setBusyId(c.id);
    try {
      await decideClockRequest(c.id, true);
      settle(c, false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Karar kaydedilemedi.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="@container overflow-hidden">
      <CardHeader
        divider
        className="bg-warning-soft/50"
        icon={<Hourglass className="text-warning!" />}
        title={
          <span className="flex items-center gap-2">
            Onay bekleyenler
            {waiting.length > 0 && <Badge tone="warning" className="tabular-nums">{waiting.length}</Badge>}
          </span>
        }
        description="Kod okutulmadan yapılan giriş ve çıkışlar. Karar verene kadar dönem kapanmaz."
      />
      {error && <Alert tone="danger" className="mx-5 mt-4" onDismiss={() => setError(null)}>{error}</Alert>}
      <ul className="divide-y divide-line">
        {rows.map((c) => {
          const done = settled[keyOf(c)];
          return (
            <li key={keyOf(c)} className="ui-collapse" data-closing={done?.step === "closing"}>
              <div className="min-h-0 overflow-hidden">
                {done ? <Told clock={c} rejected={done.rejected} /> : (
                  <Request clock={c} busy={busyId === c.id} locked={busyId !== null} onApprove={() => approve(c)} onCorrect={() => onCorrect(c)} onReject={() => setRejecting(c)} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {rejecting && <RejectModal clock={rejecting} onClose={() => setRejecting(null)} onRejected={() => settle(rejecting, true)} />}
    </Card>
  );
}

function Told({ clock, rejected }: { clock: TimeClockDto; rejected: boolean }) {
  return (
    <p role="status" className={cn("flex animate-rise-in items-center gap-3 px-5 py-4 text-sm font-medium", rejected ? "bg-danger-soft/60 text-danger-ink" : "bg-success-soft/70 text-success-ink")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0">
        <path pathLength="1" className="ui-draw" d={rejected ? "M7 7l10 10M17 7L7 17" : "M5 12.5l4.5 4.5L19 7.5"} />
      </svg>
      {clock.userFullName}, {what(clock)} {rejected ? "reddedildi" : "onaylandı"}
    </p>
  );
}

// Karar için gereken üç şey yan yana: kim, hangi saat, vardiyasına göre nerede.
function Request({ clock, busy, locked, onApprove, onCorrect, onReject }: {
  clock: TimeClockDto;
  busy: boolean;
  locked: boolean;
  onApprove: () => void;
  onCorrect: () => void;
  onReject: () => void;
}) {
  const day = clock.checkInTime.slice(0, 10);
  const planned = clock.scheduledStart && clock.scheduledEnd ? `vardiyası ${formatTime(clock.scheduledStart)}–${formatTime(clock.scheduledEnd)}` : null;
  return (
    <div className="grid items-center gap-x-6 gap-y-4 px-5 py-4 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_20.5rem]">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar name={clock.userFullName} size="lg" />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-5 text-ink">{clock.userFullName}</p>
          <p className="mt-0.5 text-[13px] tabular-nums text-muted">
            {day === todayIso() ? "Bugün" : formatDayShort(day)}
            {planned && `, ${planned}`}
          </p>
          {clock.requestNote && (
            <p className="mt-2 w-fit rounded-lg rounded-tl-sm bg-subtle px-2.5 py-1.5 text-[13px] leading-[1.125rem] text-ink-soft wrap-anywhere">{clock.requestNote}</p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        {sides(clock).map((s) => (
          <div key={s.at + s.leaving} className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning-ink [&_svg]:size-[18px]">
              {s.leaving ? <LogOut aria-hidden="true" /> : <LogIn aria-hidden="true" />}
            </span>
            <div>
              <p className="text-title leading-6 tabular-nums text-ink">
                {formatTime(s.at)} <span className="text-sm font-medium text-ink-soft">{s.leaving ? "çıkış" : "giriş"}</span>
              </p>
              <p className="text-[13px] tabular-nums text-muted">{againstShift(s.at, s.planned, s.leaving)}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 @max-[52rem]:*:flex-1">
        <Button type="button" variant="success" leftIcon={<Check />} disabled={locked} loading={busy} onClick={onApprove}>
          Onayla
        </Button>
        <Button type="button" variant="secondary" leftIcon={<Pencil />} disabled={locked} onClick={onCorrect}>
          Saati düzelt
        </Button>
        {clock.checkInPending && (
          <Button type="button" variant="ghost" disabled={locked} onClick={onReject}>
            Reddet
          </Button>
        )}
      </div>
    </div>
  );
}

function RejectModal({ clock, onClose, onRejected }: { clock: TimeClockDto; onClose: () => void; onRejected: () => void }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) {
      setError("Reddetme nedenini yaz.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await decideClockRequest(clock.id, false, note.trim());
      onClose();
      onRejected();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Karar kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Giriş reddedilsin mi?"
      description={`${clock.userFullName}, ${formatDayShort(clock.checkInTime)} ${formatTime(clock.checkInTime)}. Bu kayıt saatlerine sayılmaz. Geldi ama saat yanlışsa reddetme, saati düzelt.`}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <Field label="Neden" htmlFor="reject-note" hint="Kişiye bildirimle gider.">
            <Textarea id="reject-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Örn. o saatte şubede değildi" required data-autofocus />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Vazgeç
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            Reddet
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
