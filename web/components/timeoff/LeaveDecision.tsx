"use client";

import { useEffect, useState } from "react";
import { fetchTimeOffPreview } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { leaveDecision } from "@/lib/month-end";
import type { TimeOffPreviewDto, TimeOffRequestDto } from "@/lib/types";

// Bekleyen yıllık izin satırındaki karar bilgisi. Hesap sunucudan gelir.
export default function LeaveDecision({ request }: { request: TimeOffRequestDto }) {
  const [state, setState] = useState<{ data: TimeOffPreviewDto | null } | null>(null);
  const { id, userId, startDate, endDate, type } = request;

  useEffect(() => {
    let stale = false;
    fetchTimeOffPreview({ userId, startDate: startDate.slice(0, 10), endDate: endDate.slice(0, 10), type, exceptId: id })
      .then((data) => { if (!stale) setState({ data }); })
      .catch(() => { if (!stale) setState({ data: null }); });
    return () => { stale = true; };
  }, [id, userId, startDate, endDate, type]);

  if (!state) return <p className="mt-1 text-[13px] text-faint">Kalan gün hesaplanıyor…</p>;
  if (!state.data) return <p className="mt-1 text-[13px] text-muted">Kalan gün bilgisi alınamadı.</p>;
  const calendar = (Date.parse(endDate.slice(0, 10)) - Date.parse(startDate.slice(0, 10))) / 86_400_000 + 1;
  const { text, short } = leaveDecision(state.data, calendar);
  return <p className={cn("mt-1 text-[13px] tabular-nums", short ? "text-warning-ink" : "text-ink-soft")}>{text}</p>;
}
