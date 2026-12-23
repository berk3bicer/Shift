"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert, Button, ButtonLink, Card, useConfirm } from "@/components/ui";
import { decideTimeOffRequest } from "@/lib/api-client";
import { formatDayRange } from "@/lib/date";
import { TIME_OFF_TYPE } from "@/lib/status";
import type { TimeOffRequestDto } from "@/lib/types";

// İzinler: yanıt bekleyen talepler burada sonuçlanır, altında önümüzdeki bir haftada kimin olmadığı yazar.
export default function LeaveCard({ pending, approved, today }: { pending: TimeOffRequestDto[]; approved: TimeOffRequestDto[]; today: string }) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [decided, setDecided] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const waiting = pending.filter((r) => !decided.has(r.id));
  if (waiting.length === 0 && approved.length === 0) return null;

  async function decide(r: TimeOffRequestDto, decision: "Approve" | "Reject") {
    if (decision === "Reject") {
      const ok = await confirm({
        title: "Talep reddedilsin mi?",
        description: `${r.userFullName ?? "Personel"} için ${formatDayRange(r.startDate, r.endDate)} izin talebi reddedilir.`,
        confirmLabel: "Reddet",
        tone: "danger",
      });
      if (!ok) return;
    }
    setBusy(r.id);
    setError(null);
    try {
      await decideTimeOffRequest(r.id, decision);
      setDecided((prev) => new Set(prev).add(r.id));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "İşlem tamamlanamadı. Tekrar dene.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="overflow-hidden pb-2">
      {confirmDialog}
      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-3">
        <h2 className="text-heading text-ink">İzinler</h2>
        <ButtonLink href="/timeoff" variant="ghost" size="sm" className="-mr-2.5" rightIcon={<ArrowRight />}>Tümü</ButtonLink>
      </div>
      {error && <div className="px-5 pb-2"><Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert></div>}
      <ul>
        {waiting.map((r) => (
          <li key={r.id} className={`px-5 py-2.5 ${busy === r.id ? "opacity-60" : ""}`}>
            <p className="text-sm font-medium text-ink">{r.userFullName} izin istiyor</p>
            <p className="text-[13px] text-muted">{formatDayRange(r.startDate, r.endDate)}, {(TIME_OFF_TYPE[r.type] ?? "İzin").toLocaleLowerCase("tr")}</p>
            {r.reason && <p className="mt-0.5 text-[13px] text-ink-soft">{r.reason}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => decide(r, "Reject")}>Reddet</Button>
              <Button type="button" variant="success" size="sm" loading={busy === r.id} disabled={busy !== null} onClick={() => decide(r, "Approve")}>Onayla</Button>
            </div>
          </li>
        ))}
      </ul>
      {approved.length > 0 && (
        <ul aria-label="Yaklaşan izinler" className={waiting.length > 0 ? "mx-5 border-t border-line pt-2" : "px-5"}>
          {approved.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-x-3 py-1 text-[13px]">
              <span className="text-ink">{r.userFullName}</span>
              <span className="tabular-nums text-muted">
                {r.startDate.slice(0, 10) > today ? formatDayRange(r.startDate, r.endDate)
                  : r.endDate.slice(0, 10) === today ? "Bugün izinli" : `${formatDayRange(r.endDate, r.endDate)} gününe kadar izinli`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
