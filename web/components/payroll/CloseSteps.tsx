"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { formatMonthYear } from "@/lib/date";
import { cn } from "@/lib/cn";
import { onDay } from "@/lib/month-end";
import type { MonthReadinessDto } from "@/lib/types";
import { Button, Card, CardHeader } from "@/components/ui";

const LINK = "inline-flex min-h-10 items-center text-[13px] font-medium text-ink underline underline-offset-4 decoration-line-strong hover:decoration-ink desk:min-h-8";

// Ay sonu tek yol: saatler, ekip onayı, avans ve ek ödeme, kapat. Gerçek bir sıra olduğu için dört adım.
export default function CloseSteps({
  month,
  readiness,
  opensOn,
  canClose,
  closing,
  onCloseAll,
  canFixHours,
}: {
  month: string; // yyyy-MM
  readiness: MonthReadinessDto | null;
  /** Ay sürüyorsa kapanışın açılacağı gün. */
  opensOn: string | null;
  canClose: boolean;
  closing: boolean;
  onCloseAll: () => void;
  canFixHours: boolean;
}) {
  const r = readiness;
  const missing = r ? [...r.missingOut, ...r.pendingClock].reduce((sum, p) => sum + p.days.length, 0) + r.overtimeWaiting.weeks : 0;
  const names = r ? [...new Set([...r.missingOut, ...r.pendingClock].map((p) => p.fullName).concat(r.overtimeWaiting.people))] : [];
  const approvals = r?.approvals;
  const done = [
    !!r && missing === 0,
    !!approvals && approvals.total > 0 && approvals.approved === approvals.total,
    !!r && r.advanceRequests === 0,
    false,
  ];
  // Tik yalnız durum ekran açıkken değişince çizilir.
  const [first] = useState(done);
  const unknown = <p className="text-[13px] text-muted">Bilgi alınamadı. Sayfayı yenile.</p>;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        divider
        title={`${formatMonthYear(`${month}-01`)} kapanışı`}
        description={opensOn ? "Ay sürüyor. Rakamlar şu ana kadarki puantajdan, taslak." : undefined}
      />
      <ol className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
        <Step title="Saatler" done={done[0]} draw={done[0] && !first[0]}>
          {!r ? unknown : missing === 0 ? (
            <p className="text-[13px] text-muted">Eksik yok</p>
          ) : (
            <>
              <p className="font-semibold tabular-nums text-warning-ink">{missing} kayıt eksik</p>
              <p className="text-[13px] text-muted">{names.join(", ")}</p>
              <ul className="text-xs text-muted">
                {r.missingOut.length > 0 && <li>Çıkışı girilmemiş kayıt var</li>}
                {r.pendingClock.length > 0 && <li>Onay bekleyen giriş-çıkış ya da mola var</li>}
                {r.overtimeWaiting.weeks > 0 && <li>Onaysız fazla mesai var, aşağıdaki listeden onayla</li>}
              </ul>
              {canFixHours && <Link href={`/timeclock?month=${month}`} className={LINK}>Puantaj’a git</Link>}
            </>
          )}
        </Step>
        <Step title="Ekip onayı" done={done[1]} draw={done[1] && !first[1]}>
          {!approvals ? unknown : (
            <>
              {approvals.disputed > 0 && <p className="font-semibold tabular-nums text-warning-ink">{approvals.disputed} itiraz var</p>}
              <p className="text-[13px] tabular-nums text-muted">
                {approvals.total === 0 ? "Onaya gidecek saat yok" : `${approvals.approved} / ${approvals.total} onayladı`}
                {approvals.outdated > 0 && `, ${approvals.outdated} kişinin saati sonradan değişti`}
              </p>
              <p className="text-xs text-muted">{opensOn ? "Cetvel ay bitince gönderilir." : "Beklemeden de kapatabilirsin."}</p>
              <Link href={`/cetvel?month=${month}`} className={LINK}>Cetveli aç</Link>
            </>
          )}
        </Step>
        <Step title="Avans ve ek ödeme" done={done[2]} draw={done[2] && !first[2]}>
          {!r ? unknown : (
            <>
              {r.advanceRequests > 0 ? (
                <p className="font-semibold tabular-nums text-warning-ink">{r.advanceRequests} talep bekliyor</p>
              ) : (
                <p className="text-[13px] text-muted">Bekleyen talep yok</p>
              )}
              <Link href={`/avans?month=${month}`} className={LINK}>Avans ve ek ödemeye git</Link>
            </>
          )}
        </Step>
        <Step title="Kapat" done={false}>
          {r && r.noRate.length > 0 && (
            <p className="text-[13px] text-warning-ink">Saat ücreti girilmemiş: {r.noRate.join(", ")}</p>
          )}
          {opensOn ? (
            <p className="text-[13px] text-muted">{onDay(opensOn)} açılır</p>
          ) : canClose ? (
            <Button type="button" variant="success" className="mt-1 max-sm:w-full" leftIcon={<Check />} loading={closing} onClick={onCloseAll}>
              Ayı kapat
            </Button>
          ) : (
            <p className="text-[13px] text-muted">İşletme sahibi kapatır.</p>
          )}
        </Step>
      </ol>
    </Card>
  );
}

function Step({ title, done, draw = false, children }: { title: string; done: boolean; draw?: boolean; children: ReactNode }) {
  return (
    <li className="space-y-1 bg-surface px-5 py-4">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        {title}
        {done && (
          <svg viewBox="0 0 16 16" fill="none" role="img" aria-label="Tamam" className="size-4 text-success">
            <path d="M3 8.5 6.5 12 13 4.5" pathLength="1" className={cn(draw && "ui-draw")} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </h3>
      {children}
    </li>
  );
}
