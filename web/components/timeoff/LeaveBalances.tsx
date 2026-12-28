"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Palmtree } from "lucide-react";
import { todayIso } from "@/lib/date";
import { formatNumber } from "@/lib/format";
import { daysText, onDay, serviceText } from "@/lib/month-end";
import type { LeaveBalanceDto } from "@/lib/types";
import { Alert, Avatar, Button, Card, EmptyState } from "@/components/ui";
import LeaveCardModal from "./LeaveCardModal";
import LeaveSetupModal from "./LeaveSetupModal";

const missing = (p: LeaveBalanceDto) => !p.employmentStartDate || p.remaining === null;

export default function LeaveBalances({ rows }: { rows: LeaveBalanceDto[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [setup, setSetup] = useState<string | null>(null);
  const today = todayIso();
  const unset = rows.filter((p) => missing(p) && p.canEdit).length;
  const opened = rows.find((p) => p.userId === open);
  const settingUp = rows.find((p) => p.userId === setup);

  return (
    <>
      {unset > 0 && (
        <Alert tone="warning">{unset} kişinin işe giriş tarihi girilmedi. Girmeden kalan izin hesaplanmaz.</Alert>
      )}
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Palmtree />} title="Kimse yok" description="Ekibe kişi ekleyince kalan izinleri burada görünür." />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((p) =>
              missing(p) ? (
                <li key={p.userId} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <Avatar name={p.fullName} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{p.fullName}</p>
                    <p className="text-[13px] text-muted">İşe giriş tarihi girilmedi</p>
                  </div>
                  {p.canEdit && (
                    <Button type="button" variant="secondary" size="sm" onClick={() => setSetup(p.userId)}>
                      İşe giriş tarihini gir<span className="sr-only">: {p.fullName}</span>
                    </Button>
                  )}
                </li>
              ) : (
                <li key={p.userId}>
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpen(p.userId)} className="group flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-subtle focus-visible:-outline-offset-2!">
                    <Avatar name={p.fullName} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">{p.fullName}</span>
                      <span className="block text-[13px] text-muted">{serviceText(p.employmentStartDate!, today)}</span>
                      {p.nextDate && p.nextDays !== null && (
                        <span className="block text-[13px] text-muted">{onDay(p.nextDate)} {p.nextDays} gün eklenir</span>
                      )}
                      {p.planned > 0 && <span className="block text-[13px] text-muted">{formatNumber(p.planned)} günü planlandı</span>}
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-2xl font-semibold tracking-tight tabular-nums text-ink">{daysText(p.remaining!)}</span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </Card>
      {opened && <LeaveCardModal person={opened} onClose={() => setOpen(null)} onChanged={() => router.refresh()} />}
      {settingUp && <LeaveSetupModal person={settingUp} onClose={() => setSetup(null)} onSaved={() => { setSetup(null); router.refresh(); }} />}
    </>
  );
}
