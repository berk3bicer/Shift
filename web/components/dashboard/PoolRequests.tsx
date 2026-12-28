"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Avatar, Button, Card } from "@/components/ui";
import { decideShiftSwap, ApiClientError } from "@/lib/api-client";
import { formatDayLong, formatTime } from "@/lib/date";
import type { PendingShiftSwapDto } from "@/lib/types";

function Explanation({ text }: { text: string }) {
  return (
    <p className="mt-1.5 whitespace-pre-line break-words text-sm text-ink">
      <span className="text-muted">Açıklaması: </span>
      {text}
    </p>
  );
}

export default function PoolRequests({ requests }: { requests: PendingShiftSwapDto[] }) {
  const router = useRouter();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible = requests.filter((r) => !removed.has(r.swapId));
  if (visible.length === 0) return null;

  async function decide(id: string, decision: "approve" | "reject") {
    setBusy(id);
    setError(null);
    try {
      await decideShiftSwap(id, decision);
      setRemoved((prev) => new Set(prev).add(id));
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "İşlem tamamlanamadı. Tekrar dene.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      <h2 className="px-5 pb-1 pt-4 text-heading text-ink">Havuz talepleri</h2>
      {error && (
        <div className="px-5 pt-4">
          <Alert tone="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        </div>
      )}
      <ul className="divide-y divide-line pb-1">
        {visible.map((r) => {
          const isBusy = busy === r.swapId;
          const first = r.requestedByUserName.trim().split(/\s+/)[0] || r.requestedByUserName;
          const what = r.type === 0 ? "vardiyasını havuza sunmak istiyor" : "bu vardiyayı almak istiyor";
          return (
            <li
              key={r.swapId}
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 ${isBusy ? "opacity-60" : ""}`}
            >
              <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
                <Avatar name={r.requestedByUserName} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {first} {what}
                  </p>
                  <p className="mt-0.5 text-[13px] tabular-nums text-ink-soft">
                    {formatDayLong(r.startTime)}, <span className="whitespace-nowrap">{formatTime(r.startTime)}–{formatTime(r.endTime)}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {r.positionName}, {r.branchName}
                  </p>
                  {r.note && <Explanation text={r.note} />}
                  {r.type !== 0 && r.offeredBy && <p className="mt-1.5 text-[13px] text-ink-soft">{r.offeredBy} bıraktı</p>}
                  {r.type !== 0 && r.offerNote && <Explanation text={r.offerNote} />}
                  {r.warnings.length > 0 && (
                    <ul className="mt-1.5 space-y-1 text-xs leading-4 text-warning-ink">
                      {r.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => decide(r.swapId, "reject")}>
                  Reddet
                </Button>
                <Button
                  type="button"
                  variant="success"
                  loading={isBusy}
                  disabled={busy !== null}
                  onClick={() => decide(r.swapId, "approve")}
                >
                  Onayla
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
