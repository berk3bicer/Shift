"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert, Avatar, ButtonLink, Card, useConfirm } from "@/components/ui";
import { decideTimeOffRequest } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayRange } from "@/lib/date";
import { TIME_OFF_TYPE } from "@/lib/status";
import type { TimeOffRequestDto } from "@/lib/types";
import DecideButtons from "./DecideButtons";
import MoreRows from "./MoreRows";

const PENDING_SHOWN = 2;
const AWAY_SHOWN = 3;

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

  // Her talep kendi kutusunda: kim, ne zaman, neden, altında iki eşit düğme.
  const ask = (r: TimeOffRequestDto) => (
    <li key={r.id} className={cn("rounded-lg bg-subtle p-3", busy === r.id && "opacity-60")}>
      <div className="flex items-start gap-3">
        <Avatar name={r.userFullName} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-5 text-ink wrap-anywhere">{r.userFullName}</p>
          <p className="text-[13px] leading-[18px] text-muted"><span className="font-medium tabular-nums text-ink-soft">{formatDayRange(r.startDate, r.endDate)}</span>, {(TIME_OFF_TYPE[r.type] ?? "İzin").toLocaleLowerCase("tr")}</p>
          {r.reason && <p className="mt-1 line-clamp-2 text-[13px] leading-[18px] text-ink-soft wrap-anywhere">{r.reason}</p>}
        </div>
      </div>
      <DecideButtons busy={busy === r.id} disabled={busy !== null} onReject={() => decide(r, "Reject")} onApprove={() => decide(r, "Approve")} />
    </li>
  );
  const away = (r: TimeOffRequestDto) => (
    <li key={r.id} className="flex items-center gap-2.5 py-1.5 text-[13px] leading-[18px]">
      <Avatar name={r.userFullName} size="sm" />
      <span className="min-w-0 flex-1 text-ink wrap-anywhere">{r.userFullName}</span>
      <span className="shrink-0 tabular-nums text-muted">
        {r.startDate.slice(0, 10) > today ? formatDayRange(r.startDate, r.endDate)
          : r.endDate.slice(0, 10) === today ? "Bugün" : `${formatDayRange(r.endDate, r.endDate)} dahil`}
      </span>
    </li>
  );
  const rest = waiting.slice(PENDING_SHOWN);

  return (
    <Card className="overflow-hidden pb-3">
      {confirmDialog}
      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-3">
        <h2 className="text-heading text-ink">{waiting.length > 0 ? "İzin talepleri" : "İzinler"}</h2>
        <ButtonLink href="/timeoff" variant="ghost" size="sm" className="-mr-2.5" rightIcon={<ArrowRight />}>Tümü</ButtonLink>
      </div>
      {error && <div className="px-5 pb-2"><Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert></div>}
      {waiting.length > 0 && <ul className="space-y-2 px-3 pt-1">{waiting.slice(0, PENDING_SHOWN).map(ask)}</ul>}
      {rest.length > 0 && <MoreRows label={`${rest.length} talep daha`} className="space-y-2 px-3 pt-2">{rest.map(ask)}</MoreRows>}
      {approved.length > 0 && (
        <section className="pt-1">
          {waiting.length > 0 && <h3 className="px-5 pb-0.5 pt-2 text-[13px] font-semibold text-ink">Yaklaşan izinler</h3>}
          <ul className="px-5">{approved.slice(0, AWAY_SHOWN).map(away)}</ul>
          {approved.length > AWAY_SHOWN && <MoreRows label={`${approved.length - AWAY_SHOWN} kişi daha`} className="px-5">{approved.slice(AWAY_SHOWN).map(away)}</MoreRows>}
        </section>
      )}
    </Card>
  );
}
