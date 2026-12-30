"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCheck, ChevronDown, Coffee, Hourglass, LogIn, LogOut, Pencil, Undo2 } from "lucide-react";
import { ApiClientError, decideClockBreak, decideClockRequest } from "@/lib/api-client";
import { againstShift, isLateLeavePending, lateLeaveMinutes } from "@/lib/clock-source";
import { atTime, bulkApprovable, codelessLabel, tookText, type PendingItem } from "@/lib/clock-state";
import { cn } from "@/lib/cn";
import { formatDayShort, formatTime, todayIso } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { useWallClock } from "@/lib/use-wall-clock";
import type { ClockBreakDto, TimeClockDto } from "@/lib/types";
import { Alert, Avatar, Badge, Button, Card, CardHeader, Checkbox, Field, Modal, ModalBody, ModalFooter, Textarea } from "@/components/ui";

type Side = { leaving: boolean; at: string; planned: string | null; how: string | null };
type Of<K extends PendingItem["kind"]> = Extract<PendingItem, { kind: K }>;

const isCodeless = (c: TimeClockDto) => c.checkInPending || c.checkOutPending;

// Karar bekleyen saatler: giriş, çıkış ya da ikisi birden.
function sides(c: TimeClockDto): Side[] {
  const list: Side[] = [];
  if (c.checkInPending) list.push({ leaving: false, at: c.checkInTime, planned: c.scheduledStart, how: codelessLabel(c.method) });
  if ((c.checkOutPending || isLateLeavePending(c)) && c.checkOutTime)
    list.push({ leaving: true, at: c.checkOutTime, planned: c.lateLeaveFrom ?? c.scheduledEnd, how: c.checkOutPending ? codelessLabel(c.checkOutMethod) : null });
  return list;
}

const what = (c: TimeClockDto) => sides(c).map((s) => `${formatTime(s.at)} ${s.leaving ? "çıkışı" : "girişi"}`).join(" ve ");

// Kodsuz girişin reddi kaydı saydırmaz; geç çıkışın reddi yalnız vardiya sonrası süreyi ücretin dışında bırakır.
function outcome(item: PendingItem, rejected: boolean): string {
  if (item.kind === "ask") return rejected ? "mola isteği reddedildi" : "molası başladı";
  if (item.kind === "back") return `${formatTime(item.rest.endTime!)} moladan dönüşü onaylandı`;
  const c = item.clock;
  if (rejected && c.checkInPending) return `${what(c)} reddedildi`;
  const extra = isLateLeavePending(c) ? `${formatDuration(lateLeaveMinutes(c)!)} ${rejected ? "süreye eklenmedi" : "süreye eklendi"}` : null;
  return [isCodeless(c) && `${what(c)} onaylandı`, extra].filter(Boolean).join(", ");
}

function describe(rows: PendingItem[]): string {
  const parts: string[] = [];
  if (rows.some((r) => r.kind === "ask")) parts.push("Mola isteği sen onaylayınca başlar, kişi o ana kadar çalışıyor sayılır.");
  if (rows.some((r) => r.kind !== "ask")) {
    const late = rows.some((r) => r.kind === "clock" && isLateLeavePending(r.clock));
    parts.push(late
      ? "Vardiya sonrası süre onaylayana kadar süreye girmez, karar verene kadar dönem de kapanmaz."
      : "Düğmeyle ya da kod okutulmadan yazılan saatler. Karar verene kadar dönem kapanmaz.");
  }
  return parts.join(" ");
}

// deduct: yalnız yönetici kutuya dokunduysa gider, yoksa molanın türündeki kural geçer.
const approve = (item: PendingItem, deduct?: boolean) =>
  item.kind === "clock" ? decideClockRequest(item.clock.id, true, null, false, deduct) : decideClockBreak(item.rest.id, true, null, deduct);
const failure = (err: unknown) => (err instanceof ApiClientError ? err.message : "Karar kaydedilemedi.");

type Settled = { item: PendingItem; rejected: boolean; step: "told" | "closing" | "gone" };

// Karar bekleyenler: mola istekleri, düğmeyle ya da kodsuz yapılan işlemler ve geç çıkışlar.
// Saatler için karar verilene kadar bordro dönemi kapanmaz. Sonuçlanan satır ne olduğunu
// söyler, sonra kapanır; son satır da kapanınca kart kalkar.
export default function ClockRequests({ requests, allDates, onCorrect }: {
  requests: PendingItem[];
  allDates: boolean; // kartta, tablonun tarih aralığı dışında kalan kayıt var
  onCorrect: (c: TimeClockDto, breaks: boolean) => void;
}) {
  const router = useRouter();
  const [settled, setSettled] = useState<Record<string, Settled>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bulk, setBulk] = useState(false);
  const [rejecting, setRejecting] = useState<PendingItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deducts, setDeducts] = useState<Record<string, boolean | undefined>>({});
  const [open, setOpen] = useState(false); // uzun listenin kalanı açıldı mı
  const list = useRef<HTMLUListElement>(null);
  // Kalan açılınca klavye odağı ilk yeni satıra geçer.
  useEffect(() => {
    if (open) list.current?.children[3]?.querySelector<HTMLElement>("button, input")?.focus();
  }, [open]);

  const waiting = requests.filter((i) => !settled[i.key]);
  const shown = Object.values(settled).filter((s) => s.step !== "gone");
  // Sonuçlanan satır kapanana kadar yerinde dursun.
  const rows = [...requests.filter((i) => !settled[i.key] || settled[i.key].step !== "gone"), ...shown.map((s) => s.item).filter((i) => !requests.some((r) => r.key === i.key))];
  // Hata, satır tazelemeyle kalksa da okunana kadar kalır.
  if (rows.length === 0 && !error && !rejecting) return null;
  // Kesinti kutusuna dokunulan satır kendi Onayla'sını bekler: toplu onay seçimi göndermez.
  const eligible = waiting.filter((i) => bulkApprovable(i) && deducts[i.key] === undefined);
  const locked = busyKey !== null || bulk;
  // 4'ten çok kayıtta ilk 3'ü görünür; sonuçlanan satır nerede olursa olsun ne olduğunu söyler.
  const visible = open || rows.length <= 4 ? rows : rows.filter((i, n) => n < 3 || settled[i.key]);
  const hidden = rows.length - visible.length;
  // Toplu onay görünmeyenleri de kapsıyorsa düğme kaç kayıt olduğunu söyler.
  const coversHidden = eligible.some((i) => !visible.includes(i));

  function settle(item: PendingItem, rejected: boolean) {
    const move = (step: Settled["step"]) => setSettled((all) => ({ ...all, [item.key]: { item, rejected, step } }));
    move("told");
    setTimeout(() => move("closing"), 1500);
    setTimeout(() => move("gone"), 1750);
    router.refresh();
  }

  async function approveOne(item: PendingItem) {
    if (locked) return;
    setError(null);
    setBusyKey(item.key);
    try {
      await approve(item, deducts[item.key]);
      settle(item, false);
    } catch (err) {
      setError(`${item.clock.userFullName}: ${failure(err)}`);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function approveAll() {
    if (locked) return;
    setError(null);
    setBulk(true);
    let done = 0;
    for (const item of eligible) {
      try {
        setBusyKey(item.key);
        await approve(item);
        settle(item, false);
        done++;
      } catch (err) {
        setError(`${done} tanesi onaylandı, ${eligible.length - done} tanesi kaldı. ${item.clock.userFullName}: ${failure(err)}`);
        router.refresh();
        break;
      }
    }
    setBusyKey(null);
    setBulk(false);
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
        description={allDates ? `${describe(rows)} Bütün tarihler.`.trim() : describe(rows)}
        actions={eligible.length >= 2 || bulk ? (
          <Button type="button" size="sm" variant="secondary" leftIcon={<CheckCheck />} loading={bulk} disabled={locked} onClick={approveAll}>
            Hepsini onayla{coversHidden && ` (${eligible.length})`}
          </Button>
        ) : undefined}
      />
      {error && <Alert tone="danger" className="mx-5 mt-4" onDismiss={() => setError(null)}>{error}</Alert>}
      <ul ref={list} className="divide-y divide-line">
        {visible.map((item) => {
          const done = settled[item.key];
          const actions: Actions = {
            busy: busyKey === item.key,
            locked,
            name: item.clock.userFullName ?? "",
            deduct: deducts[item.key],
            onDeduct: (on: boolean | undefined) => setDeducts((all) => ({ ...all, [item.key]: on })),
            onApprove: () => approveOne(item),
            onCorrect: () => onCorrect(item.clock, item.kind === "back"),
            onReject: () => { setError(null); setRejecting(item); },
          };
          return (
            <li key={item.key} className="ui-collapse" data-closing={done?.step === "closing"}>
              <div className="min-h-0 overflow-hidden">
                {done ? <Told item={done.item} rejected={done.rejected} />
                  : item.kind === "ask" ? <Ask item={item} {...actions} />
                  : item.kind === "back" ? <Back item={item} {...actions} />
                  : <Request item={item} {...actions} />}
              </div>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-10 w-full items-center gap-3 border-t border-line px-5 py-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-subtle hover:text-ink"
        >
          <ChevronDown aria-hidden="true" className="size-[18px]" />
          {hidden} kayıt daha
        </button>
      )}
      {rejecting?.kind === "clock" && <RejectModal clock={rejecting.clock} onClose={() => setRejecting(null)} onRejected={() => settle(rejecting, true)} />}
      {rejecting?.kind === "ask" && <RejectBreakModal item={rejecting} onClose={() => setRejecting(null)} onRejected={() => settle(rejecting, true)} />}
    </Card>
  );
}

type Actions = { name: string; deduct: boolean | undefined; onDeduct: (on: boolean | undefined) => void; busy: boolean; locked: boolean; onApprove: () => void; onCorrect: () => void; onReject: () => void };

function Told({ item, rejected }: { item: PendingItem; rejected: boolean }) {
  return (
    <p role="status" className={cn("flex animate-rise-in items-center gap-3 px-5 py-4 text-sm font-medium", rejected ? "bg-danger-soft/60 text-danger-ink" : "bg-success-soft/70 text-success-ink")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0">
        <path pathLength="1" className="ui-draw" d={rejected ? "M7 7l10 10M17 7L7 17" : "M5 12.5l4.5 4.5L19 7.5"} />
      </svg>
      {item.clock.userFullName}, {outcome(item, rejected)}
    </p>
  );
}

// Onayla'nın altındaki kutu, molanın türüyle dolu gelir; eski hâline dönerse türün kuralı geçer (undefined).
function Deduct({ rest, name, deduct, locked, onDeduct }: { rest: ClockBreakDto } & Actions) {
  return (
    <div className="basis-full!">
      <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] text-ink-soft desk:min-h-8">
        <Checkbox checked={deduct ?? rest.deduction !== 0} disabled={locked} onChange={(e) => onDeduct(e.target.checked === (rest.deduction !== 0) ? undefined : e.target.checked)} />
        <span>Çalışma saatinden düşülsün<span className="sr-only">: {name}</span></span>
      </label>
      {rest.deduction === 2 && deduct === undefined && <p className="pl-7 text-xs text-muted">Yalnız süreyi aşan kısım düşer.</p>}
    </div>
  );
}

// Karar için gereken üç şey yan yana: kim, hangi saat ve düğmeler.
function Row({ clock, meta, note, children, buttons }: { clock: TimeClockDto; meta: string; note: string | null; children: ReactNode; buttons: ReactNode }) {
  return (
    <div className="grid items-center gap-x-6 gap-y-4 px-5 py-4 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_20.5rem]">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar name={clock.userFullName} size="lg" />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-5 text-ink">{clock.userFullName}</p>
          <p className="mt-0.5 text-[13px] tabular-nums text-muted">{meta}</p>
          {note && (
            <p className="mt-2 w-fit rounded-lg rounded-tl-sm bg-subtle px-2.5 py-1.5 text-[13px] leading-[1.125rem] text-ink-soft wrap-anywhere">{note}</p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">{children}</div>
      <div className="flex flex-wrap gap-2 @max-[52rem]:*:flex-1">{buttons}</div>
    </div>
  );
}

function Moment({ icon, title, unit, detail }: { icon: ReactNode; title: string; unit: string; detail: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning-ink [&_svg]:size-[18px]">{icon}</span>
      <div className="min-w-0">
        <p className="text-title leading-6 tabular-nums text-ink">
          {title} <span className="text-sm font-medium text-ink-soft">{unit}</span>
        </p>
        <p className="text-balance text-[13px] tabular-nums text-muted">{detail}</p>
      </div>
    </div>
  );
}

const dayText = (iso: string) => (iso.slice(0, 10) === todayIso() ? "Bugün" : formatDayShort(iso.slice(0, 10)));

const ApproveButton = ({ name, busy, locked, onApprove }: Actions) => (
  <Button type="button" aria-label={`Onayla: ${name}`} variant="success" leftIcon={<Check />} disabled={locked} loading={busy} onClick={onApprove}>
    Onayla
  </Button>
);

const CorrectButton = ({ name, locked, onCorrect }: Actions) => (
  <Button type="button" aria-label={`Saati düzelt: ${name}`} variant="secondary" leftIcon={<Pencil />} disabled={locked} onClick={onCorrect}>
    Saati düzelt
  </Button>
);

const RejectButton = ({ name, locked, onReject }: Actions) => (
  <Button type="button" aria-label={`Reddet: ${name}`} variant="ghost" disabled={locked} onClick={onReject}>
    Reddet
  </Button>
);

function Ask({ item, ...actions }: { item: Of<"ask"> } & Actions) {
  const now = useWallClock();
  const at = item.rest.requestedAt!;
  const ago = now ? Math.max(0, Math.round((Date.parse(now) - Date.parse(at.slice(0, 16))) / 60_000)) : null;
  return (
    <Row
      clock={item.clock}
      meta={`${item.rest.typeName}, ${item.rest.plannedMinutes} dk. ${dayText(item.clock.checkInTime)} ${item.nth}. molası${item.total > 0 ? `, şimdiye kadar ${formatDuration(item.total)}` : ""}`}
      note={item.rest.requestNote}
      buttons={<><ApproveButton {...actions} /><RejectButton {...actions} /><Deduct rest={item.rest} {...actions} /></>}
    >
      <Moment
        icon={<Coffee />}
        title="Molaya çıkmak istiyor"
        unit=""
        detail={`${atTime(at)} sordu${ago === null ? "" : ago < 1 ? " (az önce)" : ` (${formatDuration(ago)} önce)`}. ${codelessLabel(item.rest.startMethod)}.`}
      />
    </Row>
  );
}

function Back({ item, ...actions }: { item: Of<"back"> } & Actions) {
  const { rest, forgot } = item;
  const took = tookText(rest);
  return (
    <Row
      clock={item.clock}
      meta={`${dayText(item.clock.checkInTime)}, ${rest.typeName}`}
      note={rest.requestNote}
      buttons={<><ApproveButton {...actions} /><CorrectButton {...actions} /><Deduct rest={rest} {...actions} /></>}
    >
      <Moment
        icon={<Undo2 />}
        title={formatTime(rest.endTime!)}
        unit={forgot ? "dönüş yazılmamış" : "moladan döndü"}
        detail={forgot ? `Mola çıkışla kapandı. ${took}.` : `${codelessLabel(rest.endMethod)}. ${took}.`}
      />
    </Row>
  );
}

function Request({ item, ...actions }: { item: Of<"clock"> } & Actions) {
  const { clock, rest } = item;
  const planned = clock.scheduledStart && clock.scheduledEnd ? `vardiyası ${formatTime(clock.scheduledStart)}–${formatTime(clock.scheduledEnd)}` : null;
  return (
    <Row
      clock={clock}
      meta={`${dayText(clock.checkInTime)}${planned ? `, ${planned}` : ""}`}
      note={clock.requestNote}
      buttons={<>
        <ApproveButton {...actions} />
        <CorrectButton {...actions} />
        {(clock.checkInPending || isLateLeavePending(clock)) && <RejectButton {...actions} />}
        {rest && <Deduct rest={rest} {...actions} />}
      </>}
    >
      {sides(clock).map((s) => (
        <Moment
          key={s.at + s.leaving}
          icon={s.leaving ? <LogOut /> : <LogIn />}
          title={formatTime(s.at)}
          unit={s.leaving ? "çıkış" : "giriş"}
          detail={`${s.how ? `${s.how}, ` : ""}${againstShift(s.at, s.planned, s.leaving)}`}
        />
      ))}
      {rest && (
        <p className="basis-full text-[13px] tabular-nums text-warning-ink">
          Moladan dönüşü yazılmamış: {formatTime(rest.startTime!)} {rest.typeName} çıkışla kapandı, {tookText(rest)}. Onayla ikisini birden onaylar.
        </p>
      )}
    </Row>
  );
}

function RejectBreakModal({ item, onClose, onRejected }: { item: Of<"ask">; onClose: () => void; onRejected: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await decideClockBreak(item.rest.id, false, note.trim() || null);
      onClose();
      onRejected();
    } catch (err) {
      setError(failure(err));
      setSaving(false);
      router.refresh();
    }
  }

  return (
    <Modal title="Mola isteği reddedilsin mi?" description={`${item.clock.userFullName} çalışmaya devam eder, bildirim gider.`} onClose={onClose} dismissible={!saving}>
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <Field label="Neden" htmlFor="reject-break-note" optional hint="Kişiye bildirimle gider.">
            <Textarea id="reject-break-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Örn. on dakika sonra sor" data-autofocus />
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

// change: karar verilmiş geç çıkış tablodan çevriliyor.
export function RejectModal({ clock, change = false, onClose, onRejected }: { clock: TimeClockDto; change?: boolean; onClose: () => void; onRejected: () => void }) {
  const router = useRouter();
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
      await decideClockRequest(clock.id, false, note.trim(), change);
      onClose();
      onRejected();
    } catch (err) {
      setError(failure(err));
      setSaving(false);
      router.refresh();
    }
  }

  const extra = clock.checkInPending ? null : lateLeaveMinutes(clock);
  return (
    <Modal
      title={extra === null ? "Giriş reddedilsin mi?" : `${formatDuration(extra)} ücrete eklenmesin mi?`}
      description={extra === null
        ? `${clock.userFullName}, ${formatDayShort(clock.checkInTime)} ${formatTime(clock.checkInTime)}. Bu kayıt saatlerine sayılmaz. Geldi ama saat yanlışsa reddetme, saati düzelt.`
        : `${clock.userFullName}, ${formatDayShort(clock.checkInTime)}. Ücreti vardiya bitimine kadar hesaplanır, gerçek çıkış saati Puantaj'da kalır. Bu sürede çalıştıysa reddetme, onayla.`}
      onClose={onClose}
      dismissible={!saving}
    >
      <form onSubmit={handleSubmit}>
        <ModalBody>
          {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
          <Field label="Neden" htmlFor="reject-note" hint="Kişiye bildirimle gider.">
            <Textarea id="reject-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={extra === null ? "Örn. o saatte şubede değildi" : "Örn. vardiyası bitti, arkadaşını bekledi"} required data-autofocus />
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
