"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import MyWeekCard from "@/components/staff/MyWeekCard";
import ShiftPicker from "@/components/staff/ShiftPicker";
import TradeCard from "@/components/staff/TradeCard";
import {
  Alert,
  Avatar,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  Input,
  SegmentedControl,
  Spinner,
  Textarea,
  useConfirm,
} from "@/components/ui";
import { ApiClientError, cancelShiftTrade, createShiftTrade, fetchTradeShifts, respondShiftTrade } from "@/lib/api-client";
import { addDaysIso, formatDayLong } from "@/lib/date";
import { weekAxis } from "@/lib/day-board";
import { myWeeks } from "@/lib/my-weeks";
import { clashWith, hoursText, tradeBlockedReason } from "@/lib/shift-swap";
import type { ShiftDto, ShiftTradeDto, TradeColleagueDto, TradeShiftDto } from "@/lib/types";
import { useReveal } from "@/lib/use-reveal";

type Msg = { kind: "ok" | "err"; text: string };
type Return = "iste" | "devret";

const HISTORY_SHOWN = 5;
const SEARCH_AFTER = 8; // bundan kalabalık ekipte arama kutusu çıkar

function errText(err: unknown, fallback: string) {
  return err instanceof ApiClientError || err instanceof Error ? err.message : fallback;
}

const shiftText = (s: { startTime: string; endTime: string }) => `${formatDayLong(s.startTime)} ${hoursText(s)}`;

export default function StaffTrades({
  myUserId,
  trades,
  colleagues,
  myShifts,
  branches,
  initialShiftId,
  today,
  now,
  monday,
}: {
  myUserId: string;
  trades: ShiftTradeDto[];
  colleagues: TradeColleagueDto[];
  myShifts: ShiftDto[];
  branches: { id: string; name: string }[];
  initialShiftId: string | null;
  today: string;
  now: string;
  monday: string;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [msg, setMsg] = useState<Msg | null>(null);
  const msgRef = useReveal(msg);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // ── Öner formu ──
  const [mode, setMode] = useState<0 | 1>(0);
  const [myShiftId, setMyShiftId] = useState(initialShiftId ?? "");
  const [targetUserId, setTargetUserId] = useState("");
  const [search, setSearch] = useState("");
  const [returnKind, setReturnKind] = useState<Return>("iste");
  const [theirShifts, setTheirShifts] = useState<TradeShiftDto[]>([]);
  const [theirLoading, setTheirLoading] = useState(false);
  const [theirError, setTheirError] = useState<string | null>(null);
  const [wantShiftId, setWantShiftId] = useState("");
  const [weekOffset, setWeekOffset] = useState<0 | 1>(0);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [tried, setTried] = useState(false);

  const weekStart = addDaysIso(monday, weekOffset * 7);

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

  const blocked = (shift: ShiftDto) => tradeBlockedReason(shift, now);
  const tradable = myShifts.filter((x) => !blocked(x));
  const give = tradable.find((x) => x.id === myShiftId) ?? null;
  const wantBlocked = (x: TradeShiftDto) =>
    tradeBlockedReason(x, now) ??
    (clashWith(x, myShifts.filter((m) => m.id !== give?.id))?.overlaps ? "Bu saatlerde başka bir vardiyan var." : null);
  const want = returnKind === "iste" ? theirShifts.find((x) => x.id === wantShiftId && !wantBlocked(x)) ?? null : null;
  const target = colleagues.find((c) => c.id === targetUserId);
  const week = myWeeks(myShifts, [], monday, 2, 2)[weekOffset];
  const weekShifts = week.days.flatMap((d) => d.shifts).filter((x) => !blocked(x));

  // Göndermeden belli olan çakışmalar: arkadaşın o saatte çalışıyorsa alamaz, sen çalışıyorsan isteyemezsin.
  const theirClash = give && !theirLoading ? clashWith(give, theirShifts.filter((x) => x.id !== want?.id)) : null;
  const clashText =
    mode === 0 && target && theirClash?.overlaps
      ? `${target.fullName} ${shiftText(theirClash.shift)} çalışıyor, vardiyanı alamaz. ${
          returnKind === "iste" ? "Karşılık olarak o vardiyasını ya da başka birini seç." : "Başka birini seç."
        }`
      : null;
  const missing = [
    mode === 0 && !give && "Vereceğin vardiyayı seç.",
    !target && "Kiminle takas edeceğini seç.",
    mode === 0 && !!target && returnKind === "iste" && !want && "Karşılığında istediğin vardiyayı seç ya da “Vardiyamı devret”e geç.",
    clashText,
  ].filter((m): m is string => !!m);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (missing.length > 0) {
      setTried(true);
      return;
    }
    setSending(true);
    setMsg(null);
    try {
      await createShiftTrade({
        targetUserId,
        scope: mode,
        requesterShiftId: mode === 0 ? give!.id : null,
        targetShiftId: mode === 0 && want ? want.id : null,
        weekStart: mode === 1 ? weekStart : null,
        note: note.trim() || null,
      });
      setMsg({ kind: "ok", text: `Teklif gönderildi. ${target?.fullName ?? "Arkadaşın"} kabul edince yöneticiye gider.` });
      setMyShiftId("");
      setTargetUserId("");
      setTheirShifts([]);
      setWantShiftId("");
      setNote("");
      setTried(false);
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
  const listed = [...mine, ...(showAll ? history : history.slice(0, HISTORY_SHOWN))];

  const card = (t: ShiftTradeDto) => (
    <TradeCard
      key={t.id}
      t={t}
      myUserId={myUserId}
      busy={busyId === t.id}
      onRespond={(accept) =>
        act(
          t.id,
          () => respondShiftTrade(t.id, accept),
          accept ? "Teklifi kabul ettin. Yönetici onayı bekleniyor." : "Teklif reddedildi.",
        )
      }
      onWithdraw={() => withdraw(t)}
    />
  );

  const query = search.trim().toLocaleLowerCase("tr-TR");
  // Seçili kişi aramada elense de listede kalır.
  const people = colleagues.filter((c) => c.id === targetUserId || c.fullName.toLocaleLowerCase("tr-TR").includes(query));

  const manyBranches = branches.length > 1;
  const youGive =
    mode === 0
      ? give && shiftText(give)
      : weekShifts.length > 0
        ? weekShifts.map(shiftText).join(", ")
        : "o haftada vardiyan yok";
  const youGet =
    mode === 1
      ? target && `o haftadaki bütün vardiyalar (${target.fullName})`
      : returnKind === "devret"
        ? "karşılık yok, vardiyanı devredersin"
        : want && `${shiftText(want)}${target ? ` (${target.fullName})` : ""}`;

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
          <ul className="divide-y divide-line">{incoming.map(card)}</ul>
        </Card>
      )}

      <section aria-labelledby="trade-heading" className="space-y-4">
        <h2 id="trade-heading" className="text-heading text-ink">Takas öner</h2>
        {colleagues.length === 0 ? (
          <Card>
            <EmptyState compact icon={<ArrowLeftRight />} title="Aynı şubede takas edebileceğin kimse yok" />
          </Card>
        ) : (
          <form onSubmit={send} className="space-y-4">
            <SegmentedControl<number>
              label="Takas türü"
              value={mode}
              onChange={(v) => setMode(v === 1 ? 1 : 0)}
              options={[
                { value: 0, label: "Tek vardiya" },
                { value: 1, label: "Tüm hafta" },
              ]}
            />

            {mode === 0 ? (
              <>
                <h3 className="text-sm font-semibold text-ink">Vereceğin vardiya</h3>
                <ShiftPicker
                  shifts={myShifts}
                  selectedId={give?.id ?? null}
                  focusId={initialShiftId}
                  onSelect={(x) => setMyShiftId(x.id)}
                  blockedReason={blocked}
                  place={(x) => (manyBranches ? branches.find((b) => b.id === x.branchId)?.name ?? null : null)}
                  today={today}
                  now={now}
                  monday={monday}
                  emptyTitle="Takas edebileceğin vardiya yok"
                  emptyDescription="Yayınlanan, henüz başlamamış vardiyaların burada görünür."
                />
              </>
            ) : (
              <>
                <SegmentedControl<number>
                  label="Hangi hafta"
                  value={weekOffset}
                  onChange={(v) => setWeekOffset(v === 1 ? 1 : 0)}
                  options={[
                    { value: 0, label: "Bu hafta" },
                    { value: 1, label: "Gelecek hafta" },
                  ]}
                />
                <p className="text-[13px] text-muted">O haftanın henüz başlamamış bütün vardiyaları ikiniz arasında yer değiştirir.</p>
                <MyWeekCard week={week} axis={weekAxis(myShifts)} title={weekOffset === 0 ? "Bu hafta" : "Gelecek hafta"} today={today} now={now} />
              </>
            )}

            <Card>
              <CardBody className="space-y-3">
                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-semibold text-ink">Kiminle</legend>
                  {colleagues.length > SEARCH_AFTER && (
                    <Input
                      type="search"
                      aria-label="Kişi ara"
                      placeholder="İsim ara"
                      className="mb-2"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                    />
                  )}
                  <div role="radiogroup" aria-label="Kiminle" className="grid grid-cols-2 gap-2">
                    {people.map((c) => (
                      <label
                        key={c.id}
                        className="relative flex min-h-14 min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-line-strong p-2 transition-colors hover:bg-subtle has-checked:border-ink has-checked:bg-accent-soft has-checked:ring-1 has-checked:ring-ink has-focus-visible:ring-2 has-focus-visible:ring-accent"
                      >
                        <input
                          type="radio"
                          name="colleague"
                          className="sr-only"
                          checked={targetUserId === c.id}
                          onChange={() => pickColleague(c.id)}
                        />
                        <Avatar name={c.fullName} />
                        <span className="min-w-0">
                          <span className="block break-words text-[13px] font-medium leading-4 text-ink">{c.fullName}</span>
                          {c.positionName && <span className="block break-words text-xs text-muted">{c.positionName}</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                  {people.length === 0 && <p className="text-[13px] text-muted">Bu isimde kimse yok.</p>}
                </fieldset>
              </CardBody>
            </Card>

            {mode === 0 && target && (
              <>
                <h3 className="text-sm font-semibold text-ink">Karşılık</h3>
                <SegmentedControl<Return>
                  label="Karşılık"
                  value={returnKind}
                  onChange={setReturnKind}
                  options={[
                    { value: "iste", label: "Karşılık iste" },
                    { value: "devret", label: "Vardiyamı devret" },
                  ]}
                />
                {clashText && <Alert tone="warning">{clashText}</Alert>}
                {returnKind === "iste" &&
                  (theirLoading ? (
                    <p className="flex items-center gap-2 text-sm text-muted">
                      <Spinner /> Vardiyalar yükleniyor
                    </p>
                  ) : theirError ? (
                    <Alert tone="danger">{theirError}</Alert>
                  ) : (
                    <ShiftPicker
                      key={`${targetUserId}-${theirShifts.length}`}
                      shifts={theirShifts}
                      selectedId={want?.id ?? null}
                      onSelect={(x) => setWantShiftId(x.id)}
                      blockedReason={wantBlocked}
                      place={(x) => (manyBranches ? x.branchName : null)}
                      today={today}
                      now={now}
                      monday={monday}
                      summaryLabel="İstediğin vardiya"
                      emptyTitle="İsteyebileceğin vardiya yok"
                      emptyDescription={`${target.fullName} için karşılık istenebilecek vardiya yok.`}
                    />
                  ))}
              </>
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

            <div className="space-y-1 rounded-xl border border-line-strong bg-surface px-4 py-3 text-[13px] tabular-nums">
              <p className="break-words text-ink">
                <span className="text-muted">Sen verirsin: </span>
                {youGive || "henüz seçmedin"}
              </p>
              <p className="break-words text-ink">
                <span className="text-muted">Sen alırsın: </span>
                {youGet || "henüz seçmedin"}
              </p>
            </div>

            {tried && missing.some((m) => m !== clashText) && (
              <Alert tone="danger">
                {missing.filter((m) => m !== clashText).map((m) => (
                  <span key={m} className="block">{m}</span>
                ))}
              </Alert>
            )}

            <Button type="submit" size="lg" fullWidth loading={sending}>
              Teklifi gönder
            </Button>
          </form>
        )}
      </section>

      <Card>
        <CardHeader divider title="Taleplerim" description="Önerdiğin ve devam eden takaslar." />
        {mine.length === 0 && history.length === 0 ? (
          <EmptyState compact icon={<ArrowLeftRight />} title="Henüz takas talebin yok" description="Önerdiğin teklifler burada görünür." />
        ) : (
          <>
            <ul className="divide-y divide-line">{listed.map(card)}</ul>
            {!showAll && history.length > HISTORY_SHOWN && (
              <div className="border-t border-line p-2">
                <Button type="button" variant="ghost" fullWidth onClick={() => setShowAll(true)}>
                  Eskileri göster
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
      {confirmDialog}
    </div>
  );
}
