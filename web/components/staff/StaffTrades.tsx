"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import { ApiClientError, cancelShiftTrade, createShiftTrade, fetchTradeShifts, respondShiftTrade } from "@/lib/api-client";
import { addDaysIso, formatDayRange, formatDayShort, formatTime, formatWeekdayShort, thisMondayIso } from "@/lib/date";
import { useReveal } from "@/lib/use-reveal";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  SegmentedControl,
  Select,
  Spinner,
  Textarea,
  useConfirm,
} from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import type { ShiftDto, ShiftTradeDto, TradeColleagueDto, TradeShiftDto } from "@/lib/types";

const STATUS: Record<number, { label: string; tone: BadgeTone }> = {
  0: { label: "Karşı kişinin kabulü bekleniyor", tone: "warning" },
  1: { label: "Yönetici onayı bekleniyor", tone: "info" },
  2: { label: "Onaylandı", tone: "success" },
  3: { label: "Reddedildi", tone: "danger" },
  4: { label: "Vazgeçildi", tone: "neutral" },
};

type Msg = { kind: "ok" | "err"; text: string };

function errText(err: unknown, fallback: string) {
  return err instanceof ApiClientError || err instanceof Error ? err.message : fallback;
}

function shiftLabel(s: { startTime: string; endTime: string }) {
  return `${formatWeekdayShort(s.startTime)} ${formatDayShort(s.startTime)} ${formatTime(s.startTime)}–${formatTime(s.endTime)}`;
}

// Radyo satırı: büyük dokunma hedefi (≥40px).
function RadioRow({
  name,
  checked,
  onChange,
  title,
  meta,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  meta?: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-subtle has-checked:bg-accent-soft">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-4 shrink-0 accent-primary" />
      <span className="min-w-0">
        <span className="block text-sm font-medium tabular-nums text-ink">{title}</span>
        {meta && <span className="block text-xs text-muted">{meta}</span>}
      </span>
    </label>
  );
}

function tradeSummary(t: ShiftTradeDto) {
  if (t.scope === 1) {
    const range = t.weekStart ? formatDayRange(t.weekStart, addDaysIso(t.weekStart, 6)) : "";
    return {
      main: `${range} haftasının tüm vardiyaları`,
      sub: `${t.requesterShifts.length} vardiya ⇄ ${t.targetShifts.length} vardiya`,
    };
  }
  const give = t.requesterShifts[0];
  const get = t.targetShifts[0];
  return {
    main: give ? shiftLabel(give) : "Vardiya",
    sub: get ? `⇄ ${shiftLabel(get)}` : "→ devir",
  };
}

export default function StaffTrades({
  myUserId,
  trades,
  colleagues,
  myShifts,
}: {
  myUserId: string;
  trades: ShiftTradeDto[];
  colleagues: TradeColleagueDto[];
  myShifts: ShiftDto[];
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [msg, setMsg] = useState<Msg | null>(null);
  const msgRef = useReveal(msg);
  const [busyId, setBusyId] = useState<string | null>(null);

  // ── Öner formu ──
  const [mode, setMode] = useState<0 | 1>(0);
  const [myShiftId, setMyShiftId] = useState("");
  const [targetUserId, setTargetUserId] = useState("");
  const [theirShifts, setTheirShifts] = useState<TradeShiftDto[]>([]);
  const [theirLoading, setTheirLoading] = useState(false);
  const [theirError, setTheirError] = useState<string | null>(null);
  const [wantShiftId, setWantShiftId] = useState(""); // "" = devir
  const [weekOffset, setWeekOffset] = useState<0 | 1>(0);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const thisMonday = thisMondayIso();
  const weekStart = addDaysIso(thisMonday, weekOffset * 7);

  // Seçilen kişinin vardiyalarını yükle (yalnız tek vardiya modunda).
  useEffect(() => {
    if (mode !== 0 || !targetUserId) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- yükleme durumu istekle birlikte başlar
    setTheirLoading(true);
    setTheirError(null);
    fetchTradeShifts(targetUserId)
      .then((list) => {
        if (alive) setTheirShifts(list);
      })
      .catch((err) => {
        if (alive) {
          setTheirShifts([]);
          setTheirError(errText(err, "Vardiyalar alınamadı."));
        }
      })
      .finally(() => {
        if (alive) setTheirLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [mode, targetUserId]);

  function pickColleague(id: string) {
    setTargetUserId(id);
    setWantShiftId("");
    setTheirShifts([]);
    setTheirError(null);
  }

  const target = colleagues.find((c) => c.id === targetUserId);
  const canSend = !!targetUserId && (mode === 1 || !!myShiftId);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!canSend || sending) return;
    setSending(true);
    setMsg(null);
    try {
      await createShiftTrade({
        targetUserId,
        scope: mode,
        requesterShiftId: mode === 0 ? myShiftId : null,
        targetShiftId: mode === 0 && wantShiftId ? wantShiftId : null,
        weekStart: mode === 1 ? weekStart : null,
        note: note.trim() || null,
      });
      setMsg({ kind: "ok", text: `Teklif gönderildi. ${target?.fullName ?? "Arkadaşın"} kabul edince yöneticiye gider.` });
      setMyShiftId("");
      setTargetUserId("");
      setTheirShifts([]);
      setWantShiftId("");
      setNote("");
      router.refresh();
    } catch (err) {
      setMsg({ kind: "err", text: errText(err, "Takas önerilemedi.") });
    } finally {
      setSending(false);
    }
  }

  async function act(id: string, fn: () => Promise<void>, okText: string) {
    setBusyId(id);
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: "ok", text: okText });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "err", text: errText(err, "İşlem başarısız.") });
    } finally {
      setBusyId(null);
    }
  }

  async function withdraw(t: ShiftTradeDto) {
    const ok = await confirm({
      title: "Teklifi geri çek",
      description: "Bu takas teklifi iptal edilir. Vardiyalarında bir değişiklik olmaz.",
      confirmLabel: "Geri çek",
      tone: "danger",
    });
    if (ok) await act(t.id, () => cancelShiftTrade(t.id), "Teklif geri çekildi.");
  }

  const incoming = trades.filter((t) => t.targetUserId === myUserId && t.status === 0);
  const history = trades.filter((t) => t.status >= 2);
  const mine = trades.filter((t) => t.status < 2 && !incoming.includes(t));

  function TradeCard({ t, dim }: { t: ShiftTradeDto; dim?: boolean }) {
    const st = STATUS[t.status] ?? { label: "Bilinmiyor", tone: "neutral" as BadgeTone };
    const sum = tradeSummary(t);
    const isIncoming = t.targetUserId === myUserId;
    const busy = busyId === t.id;
    return (
      <li className={`space-y-2.5 px-5 py-3.5 ${dim ? "opacity-60" : ""} ${busy ? "opacity-60" : ""}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm font-semibold text-ink">
            {isIncoming ? `${t.requesterName} sana teklif etti` : `Teklifin: ${t.targetName}`}
          </p>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>
        <div className="text-[13px] tabular-nums text-ink-soft">
          <p>{sum.main}</p>
          <p className="text-muted">{sum.sub}</p>
        </div>
        {t.note && <p className="text-xs text-muted">{t.note}</p>}
        {t.status === 0 && isIncoming && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="success"
              size="lg"
              loading={busy}
              disabled={busy}
              onClick={() => act(t.id, () => respondShiftTrade(t.id, true), "Teklifi kabul ettin. Yönetici onayı bekleniyor.")}
            >
              Kabul et
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={busy}
              onClick={() => act(t.id, () => respondShiftTrade(t.id, false), "Teklif reddedildi.")}
            >
              Reddet
            </Button>
          </div>
        )}
        {t.status < 2 && t.requesterUserId === myUserId && (
          <Button type="button" variant="danger-soft" size="lg" disabled={busy} loading={busy} onClick={() => withdraw(t)}>
            Geri çek
          </Button>
        )}
      </li>
    );
  }

  const noColleagues = colleagues.length === 0;

  return (
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-2 panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {msg && (
        <Alert className="panel:lg:col-span-full" ref={msgRef} tone={msg.kind === "ok" ? "success" : "danger"} onDismiss={() => setMsg(null)}>
          {msg.text}
        </Alert>
      )}

      {incoming.length > 0 && (
        <Card className="panel:lg:col-span-full">
          <CardHeader divider title="Sana gelen teklifler" description="Kabul edersen yönetici onayına gider." />
          <ul className="divide-y divide-line">
            {incoming.map((t) => (
              <TradeCard key={t.id} t={t} />
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader divider title="Takas öner" description="Önce neyi değiştireceğini seç." />
        {noColleagues ? (
          <EmptyState compact icon={<ArrowLeftRight />} title="Aynı şubede takas edebileceğin kimse yok" />
        ) : (
          <form onSubmit={send}>
            <CardBody className="space-y-5">
              <SegmentedControl<number>
                label="Takas türü"
                value={mode}
                onChange={(v) => setMode(v === 1 ? 1 : 0)}
                options={[
                  { value: 0, label: "Tek vardiya" },
                  { value: 1, label: "Tüm hafta" },
                ]}
              />

              {mode === 0 && (
                <Field label="Vereceğin vardiya">
                  {myShifts.length === 0 ? (
                    <p className="rounded-lg border border-line bg-subtle px-3 py-3 text-sm text-muted">
                      Takas edebileceğin, yayında ve henüz başlamamış vardiyan yok.
                    </p>
                  ) : (
                    <div role="radiogroup" className="divide-y divide-line overflow-hidden rounded-lg border border-line-strong">
                      {myShifts.map((s) => (
                        <RadioRow
                          key={s.id}
                          name="my-shift"
                          checked={myShiftId === s.id}
                          onChange={() => setMyShiftId(s.id)}
                          title={shiftLabel(s)}
                          meta={s.positionName}
                        />
                      ))}
                    </div>
                  )}
                </Field>
              )}

              {mode === 1 && (
                <Field
                  label="Hangi hafta"
                  hint="O haftanın henüz başlamamış bütün vardiyaları ikiniz arasında yer değiştirir."
                >
                  <SegmentedControl<number>
                    label="Hafta"
                    value={weekOffset}
                    onChange={(v) => setWeekOffset(v === 1 ? 1 : 0)}
                    options={[
                      { value: 0, label: `Bu hafta · ${formatDayRange(thisMonday, addDaysIso(thisMonday, 6))}` },
                      {
                        value: 1,
                        label: `Sonraki hafta · ${formatDayRange(addDaysIso(thisMonday, 7), addDaysIso(thisMonday, 13))}`,
                      },
                    ]}
                  />
                </Field>
              )}

              <Field label="Kiminle" htmlFor="trade-colleague">
                <Select
                  id="trade-colleague"
                  controlSize="lg"
                  value={targetUserId}
                  onChange={(e) => pickColleague(e.target.value)}
                >
                  <option value="">Meslektaş seç</option>
                  {colleagues.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                      {c.positionName ? ` · ${c.positionName}` : ""}
                    </option>
                  ))}
                </Select>
              </Field>

              {mode === 0 && targetUserId && (
                <Field label="Karşılık">
                  {theirLoading ? (
                    <p className="flex items-center gap-2 text-sm text-muted">
                      <Spinner /> Vardiyalar yükleniyor
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <div role="radiogroup" className="divide-y divide-line overflow-hidden rounded-lg border border-line-strong">
                        <RadioRow
                          name="want-shift"
                          checked={wantShiftId === ""}
                          onChange={() => setWantShiftId("")}
                          title="Karşılık istemiyorum, vardiyamı devret"
                        />
                        {theirShifts.map((s) => (
                          <RadioRow
                            key={s.id}
                            name="want-shift"
                            checked={wantShiftId === s.id}
                            onChange={() => setWantShiftId(s.id)}
                            title={`Karşılığında iste: ${shiftLabel(s)}`}
                            meta={s.positionName}
                          />
                        ))}
                      </div>
                      {theirError && <p className="text-xs text-danger">{theirError}</p>}
                      {!theirError && theirShifts.length === 0 && (
                        <p className="text-xs text-muted">{target?.fullName ?? "Bu kişi"} için karşılık istenebilecek vardiya yok.</p>
                      )}
                    </div>
                  )}
                </Field>
              )}

              <Field label="Not" htmlFor="trade-note" optional>
                <Textarea
                  id="trade-note"
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Kısa bir not ekleyebilirsin"
                />
              </Field>

              <Button type="submit" size="lg" fullWidth loading={sending} disabled={!canSend}>
                Teklifi gönder
              </Button>
            </CardBody>
          </form>
        )}
      </Card>

      <Card>
        <CardHeader divider title="Taleplerim" description="Önerdiğin ve devam eden takaslar." />
        {mine.length === 0 && history.length === 0 ? (
          <EmptyState compact icon={<ArrowLeftRight />} title="Henüz takas talebin yok" description="Önerdiğin teklifler burada görünür." />
        ) : (
          <ul className="divide-y divide-line">
            {mine.map((t) => (
              <TradeCard key={t.id} t={t} />
            ))}
            {history.map((t) => (
              <TradeCard key={t.id} t={t} dim />
            ))}
          </ul>
        )}
      </Card>
      {confirmDialog}
    </div>
  );
}
