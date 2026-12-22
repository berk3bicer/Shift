"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { Alert, Avatar, Button, Card, CardHeader } from "@/components/ui";
import { decideShiftSwap, ApiClientError } from "@/lib/api-client";
import { formatDayShort, formatTime } from "@/lib/date";
import type { PendingShiftSwapDto } from "@/lib/types";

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
      <CardHeader title="Havuz talepleri" description="Vardiya havuzunda onayını bekleyen talepler." icon={<Repeat />} divider />
      {error && (
        <div className="px-5 pt-4">
          <Alert tone="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        </div>
      )}
      <ul className="divide-y divide-line">
        {visible.map((r) => {
          const isBusy = busy === r.swapId;
          const first = r.requestedByUserName.trim().split(/\s+/)[0] || r.requestedByUserName;
          const what = r.type === 0 ? "vardiyasını havuza sunmak istiyor" : "bu vardiyayı almak istiyor";
          return (
            <li
              key={r.swapId}
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 ${isBusy ? "opacity-60" : ""}`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={r.requestedByUserName} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {first} {what}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted">
                    {r.positionName} · {r.branchName} · {formatDayShort(r.startTime.slice(0, 10))} {formatTime(r.startTime)}–
                    {formatTime(r.endTime)}
                  </p>
                  {r.warnings.length > 0 && (
                    <ul className="mt-1.5 space-y-1 text-xs leading-4 text-warning-ink">
                      {r.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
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
