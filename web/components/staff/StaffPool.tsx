"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Repeat } from "lucide-react";
import ShiftPicker from "@/components/staff/ShiftPicker";
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, Field, SegmentedControl, Textarea, useConfirm } from "@/components/ui";
import { giveShift, takeShift, withdrawShift } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayLong } from "@/lib/date";
import { positionTone } from "@/lib/position-color";
import { clashWith, giveBlockedReason, groupByDay, hoursText } from "@/lib/shift-swap";
import type { MyPoolOfferDto, ShiftDto, ShiftPoolItemDto, ShiftPoolStateDto } from "@/lib/types";
import { useReveal } from "@/lib/use-reveal";

export type PoolSection = "al" | "birak";

const NOTE_LIMIT = 300;

// Personel Vardiya Havuzu: (1) havuzdaki vardiyayı al, (2) kendi vardiyanı açıklama yazarak bırak,
// kimse almadan geri çek. Kimlik JWT'den; onay modunda talep beklemede kalır (sunucu karar verir).
export default function StaffPool({
  offers,
  myShifts,
  pool,
  state,
  branches,
  initialSection,
  initialShiftId,
  today,
  now,
  monday,
}: {
  offers: MyPoolOfferDto[]; // havuza bıraktıklarım, henüz alınmamış
  myShifts: ShiftDto[];
  pool: ShiftPoolItemDto[];
  state: ShiftPoolStateDto;
  branches: { id: string; name: string }[];
  initialSection: PoolSection;
  initialShiftId: string | null;
  today: string;
  now: string;
  monday: string;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [section, setSection] = useState<PoolSection>(initialSection);
  const [selectedId, setSelectedId] = useState(initialShiftId);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const msgRef = useReveal(msg);

  const formRef = useRef<HTMLDivElement>(null);

  // Telefonda açıklama alanı kartın altında, ekranın dışında kalır: dokununca görünür yere gelsin.
  function pick(shift: ShiftDto) {
    setSelectedId(shift.id);
    setNoteError(false);
    requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({
        block: "nearest",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      }),
    );
  }

  const blocked = (s: ShiftDto) => giveBlockedReason(s, offers, now);
  const selected = myShifts.find((s) => s.id === selectedId && !blocked(s)) ?? null;

  async function run(id: string, fn: () => Promise<string>) {
    setBusyId(id);
    setMsg(null);
    try {
      setMsg({ kind: "ok", text: await fn() });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "İşlem başarısız." });
      router.refresh(); // en sık neden: vardiya bu arada değişti (biri aldı)
    } finally {
      setBusyId(null);
    }
  }

  async function give(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || busyId) return;
    const text = note.trim();
    if (!text) {
      setNoteError(true);
      noteRef.current?.focus();
      return;
    }
    await run(selected.id, async () => {
      const pending = await giveShift(selected.id, text);
      setSelectedId(null);
      setNote("");
      return pending ? "Talebin yöneticiye gitti. Onaylayınca vardiya havuza düşer." : "Vardiya havuza bırakıldı.";
    });
  }

  async function take(p: ShiftPoolItemDto) {
    const ok = await confirm({
      title: "Bu vardiyayı al",
      description: `${formatDayLong(p.startTime)}, ${hoursText(p)}, ${p.positionName}. ${
        state.needsApproval ? "Yöneticin onaylayınca senin olur." : "Hemen senin olur."
      }`,
      confirmLabel: "Vardiyayı al",
    });
    if (!ok) return;
    await run(p.id, async () =>
      (await takeShift(p.id)) ? "Talebin yöneticiye gitti. Onaylayınca vardiya senin olur." : "Vardiya alındı.",
    );
  }

  const alert = msg && (
    <Alert ref={msgRef} tone={msg.kind === "ok" ? "success" : "danger"} onDismiss={() => setMsg(null)}>
      {msg.text}
    </Alert>
  );

  const myOffers = offers.length > 0 && (
    <Card>
      <CardHeader divider title="Havuza bıraktıkların" description="Biri alana kadar vardiya senin. Vazgeçersen geri çek." />
      <ul className="divide-y divide-line">
        {offers.map((o) => (
          <li key={o.shiftId} className="flex items-start gap-3 px-5 py-3.5">
            <Dot color={o.positionColor} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{formatDayLong(o.startTime)}</p>
              <p className="text-[13px] tabular-nums text-ink-soft">
                {hoursText(o)}, {o.positionName}
              </p>
              {o.note && <p className="mt-1 whitespace-pre-line break-words text-[13px] text-muted">Açıklaman: {o.note}</p>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Badge tone={o.awaitingApproval ? "neutral" : "warning"}>
                  {o.awaitingApproval ? "Yönetici onayı bekliyor" : "Havuzda"}
                </Badge>
                <Button
                  type="button"
                  variant="secondary"
                  loading={busyId === o.shiftId}
                  disabled={busyId !== null}
                  onClick={() =>
                    run(o.shiftId, async () => {
                      await withdrawShift(o.shiftId);
                      return "Vardiya geri çekildi, yine senin.";
                    })
                  }
                >
                  Geri çek
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );

  if (state.closed) {
    return (
      <div className="space-y-6">
        {alert}
        <EmptyState
          bordered
          icon={<Repeat />}
          title="Vardiya havuzu kapalı"
          description="İşletmen havuzu kapatmış. Vardiyanı bir arkadaşınla takas edebilirsin."
          action={
            <ButtonLink href="/today/trades" leftIcon={<ArrowLeftRight />}>
              Takas öner
            </ButtonLink>
          }
        />
        {myOffers}
      </div>
    );
  }

  return (
    <div className="space-y-4 panel:lg:grid panel:lg:grid-cols-2 panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {alert && <div className="panel:lg:col-span-full">{alert}</div>}

      <div className="panel:lg:hidden">
        <SegmentedControl<PoolSection>
          label="Havuzda ne yapacaksın"
          value={section}
          onChange={setSection}
          options={[
            { value: "al", label: "Vardiya al", count: pool.length },
            { value: "birak", label: "Vardiya bırak" },
          ]}
        />
      </div>

      <section aria-label="Vardiya al" className={cn(section !== "al" && "hidden panel:lg:block")}>
        <Card>
          <CardHeader divider title="Alabileceğin vardiyalar" />
          {pool.length === 0 ? (
            <EmptyState compact icon={<Repeat />} title="Havuzda vardiya yok" description="Uygun bir vardiya çıkınca burada görünür." />
          ) : (
            <div className="divide-y divide-line">
              {groupByDay(pool).map((group) => (
                <div key={group.day}>
                  <h3 className="bg-subtle px-5 py-2 text-[13px] font-semibold text-ink">{formatDayLong(group.day)}</h3>
                  <ul className="divide-y divide-line">
                    {group.items.map((p) => {
                      const clash = clashWith(p, myShifts);
                      return (
                        <li key={p.id} className="flex items-start gap-3 px-5 py-3.5">
                          <Dot color={p.positionColor} />
                          <div className="min-w-0 flex-1">
                            <p className="text-lg font-semibold leading-6 tabular-nums text-ink">{hoursText(p)}</p>
                            <p className="break-words text-[13px] text-ink-soft">
                              {p.positionName}, {p.branchName}
                            </p>
                            <p className="text-[13px] text-muted">{p.userFullName ? `${p.userFullName} bıraktı` : "Açık vardiya"}</p>
                            {p.notes && <p className="mt-1 whitespace-pre-line break-words text-[13px] text-muted">Yönetici notu: {p.notes}</p>}
                            {p.askedByMe ? (
                              <Badge className="mt-2">Yönetici onayı bekliyor</Badge>
                            ) : (
                              clash && (
                                <p className={cn("mt-1 text-[13px] tabular-nums", clash.overlaps ? "font-medium text-warning-ink" : "text-muted")}>
                                  {clash.overlaps ? "Bu saatlerde vardiyan var" : `Aynı gün ${hoursText(clash.shift)} çalışıyorsun`}
                                </p>
                              )
                            )}
                          </div>
                          {!p.askedByMe && (
                            <Button
                              type="button"
                              variant="success"
                              size="lg"
                              loading={busyId === p.id}
                              disabled={busyId !== null || clash?.overlaps}
                              aria-label={`Al: ${formatDayLong(p.startTime)}, ${hoursText(p)}`}
                              onClick={() => take(p)}
                            >
                              Al
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      <section aria-label="Vardiya bırak" className={cn("space-y-4", section !== "birak" && "hidden panel:lg:block")}>
        <p className="text-sm text-muted">Bırakmak istediğin vardiyaya dokun.</p>
        <ShiftPicker
          shifts={myShifts}
          selectedId={selected?.id ?? null}
          focusId={initialShiftId}
          onSelect={pick}
          blockedReason={blocked}
          place={(s) => (branches.length > 1 ? branches.find((b) => b.id === s.branchId)?.name ?? null : null)}
          today={today}
          now={now}
          monday={monday}
          emptyTitle="Bırakabileceğin vardiya yok"
          emptyDescription="Yayınlanan, henüz başlamamış vardiyaların burada görünür."
        />
        {selected && (
          <div ref={formRef} className="scroll-mb-[calc(var(--bar)+1rem)]">
          <Card>
            <form onSubmit={give} noValidate>
              <CardBody className="space-y-4">
                <Field
                  label="Neden bırakıyorsun?"
                  htmlFor="pool-note"
                  hint="Yalnız yöneticilerin görür. Arkadaşların görmez."
                  error={noteError ? "Neden bıraktığını kısaca yaz." : undefined}
                >
                  <Textarea
                    ref={noteRef}
                    id="pool-note"
                    rows={3}
                    required
                    maxLength={NOTE_LIMIT}
                    aria-invalid={noteError || undefined}
                    placeholder="Örneğin: O gün sınavım var."
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      if (e.target.value.trim()) setNoteError(false);
                    }}
                  />
                </Field>
                {note.length >= NOTE_LIMIT - 50 && (
                  <p className="-mt-2 text-right text-xs tabular-nums text-muted">
                    {note.length}/{NOTE_LIMIT}
                  </p>
                )}
                <div className="space-y-2">
                  <Button type="submit" size="lg" fullWidth loading={busyId === selected.id} disabled={busyId !== null}>
                    Havuza bırak
                  </Button>
                  <p className="text-center text-[13px] text-muted">
                    {state.needsApproval ? "Yöneticin onaylayınca havuza düşer." : "Hemen havuza düşer. Biri alana kadar vardiya senin."}
                  </p>
                </div>
                <ButtonLink href={`/today/trades?vardiya=${selected.id}`} variant="ghost" fullWidth leftIcon={<ArrowLeftRight />}>
                  Bir arkadaşınla takas et
                </ButtonLink>
              </CardBody>
            </form>
          </Card>
          </div>
        )}
        {myOffers}
      </section>
      {confirmDialog}
    </div>
  );
}

function Dot({ color }: { color: string | null }) {
  return <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: positionTone(color) }} />;
}
