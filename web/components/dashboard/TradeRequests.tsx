"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import { Alert, Avatar, Button, Card, CardHeader } from "@/components/ui";
import { decideShiftTrade, ApiClientError } from "@/lib/api-client";
import { addDaysIso, formatDayRange, formatDayShort, formatTime, formatWeekdayShort } from "@/lib/date";
import type { ShiftTradeDto, TradeShiftDto } from "@/lib/types";

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

function shiftLabel(s: TradeShiftDto): string {
  const day = s.startTime.slice(0, 10);
  return `${formatWeekdayShort(day)} ${formatDayShort(day)} ${formatTime(s.startTime)}–${formatTime(s.endTime)} ${s.positionName}`.trim();
}

function shortLabel(s: TradeShiftDto): string {
  const day = s.startTime.slice(0, 10);
  return `${formatWeekdayShort(day)} ${formatTime(s.startTime)}–${formatTime(s.endTime)}`;
}

function weekSummary(shifts: TradeShiftDto[]): string {
  if (shifts.length === 0) return "vardiya yok";
  const sorted = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const head = sorted.slice(0, 4).map(shortLabel).join(", ");
  const more = sorted.length > 4 ? ` +${sorted.length - 4} daha` : "";
  return `${sorted.length} vardiya: ${head}${more}`;
}

export default function TradeRequests({ requests }: { requests: ShiftTradeDto[] }) {
  const router = useRouter();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const visible = requests.filter((r) => !removed.has(r.id));
  if (visible.length === 0) return null;

  async function decide(id: string, approve: boolean) {
    setBusy(id);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      await decideShiftTrade(id, approve);
      setRemoved((prev) => new Set(prev).add(id));
      router.refresh();
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "İşlem tamamlanamadı. Tekrar dene.";
      setErrors((prev) => ({ ...prev, [id]: msg }));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Takas talepleri"
        description="Personelin kendi arasında önerdiği, onayını bekleyen takaslar."
        icon={<ArrowLeftRight />}
        divider
      />
      <ul className="divide-y divide-line">
        {visible.map((r) => {
          const isBusy = busy === r.id;
          const isWeek = r.scope === 1;
          const a = firstOf(r.requesterName);
          const b = firstOf(r.targetName);
          const error = errors[r.id];
          return (
            <li key={r.id} className={`px-5 py-3.5 ${isBusy ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <Avatar name={r.requesterName} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {a} ile {b} {isWeek ? "hafta takası" : "vardiya takası"}
                    </p>
                    {isWeek ? (
                      <div className="mt-0.5 space-y-0.5 text-xs tabular-nums text-muted">
                        <p>
                          {r.weekStart ? `${formatDayRange(r.weekStart, addDaysIso(r.weekStart, 6))} haftasının tüm vardiyaları` : "Haftanın tüm vardiyaları"}
                        </p>
                        <p>
                          {a} verir, {weekSummary(r.requesterShifts)}
                        </p>
                        <p>
                          {b} verir, {weekSummary(r.targetShifts)}
                        </p>
                      </div>
                    ) : (
                      <div className="mt-0.5 space-y-0.5 text-xs tabular-nums text-muted">
                        {r.requesterShifts.map((s) => (
                          <p key={s.id}>
                            {a} verir: {shiftLabel(s)}
                          </p>
                        ))}
                        {r.targetShifts.length === 0 ? (
                          <p>Karşılık yok, devir</p>
                        ) : (
                          r.targetShifts.map((s) => (
                            <p key={s.id}>
                              {b} verir: {shiftLabel(s)}
                            </p>
                          ))
                        )}
                      </div>
                    )}
                    {r.note && <p className="mt-1 text-xs text-muted">{r.note}</p>}
                    {r.warnings.length > 0 && (
                      <ul className="mt-1.5 space-y-1 text-xs leading-4 text-warning-ink">
                        {r.warnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-1 text-xs text-muted">Onaylarsan vardiyalar hemen el değiştirir.</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => decide(r.id, false)}>
                    Reddet
                  </Button>
                  <Button
                    type="button"
                    variant="success"
                    loading={isBusy}
                    disabled={busy !== null}
                    onClick={() => decide(r.id, true)}
                  >
                    Onayla
                  </Button>
                </div>
              </div>
              {error && (
                <div className="mt-3">
                  <Alert
                    tone="danger"
                    onDismiss={() =>
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next[r.id];
                        return next;
                      })
                    }
                  >
                    {error}
                  </Alert>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
