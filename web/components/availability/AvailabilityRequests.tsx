"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Hourglass } from "lucide-react";
import { ApiClientError, decideAvailabilities } from "@/lib/api-client";
import { DAY_LABELS, byWeekday, formatHoursOff } from "@/lib/availability";
import { Alert, Avatar, Button, Card, CardHeader } from "@/components/ui";
import type { PendingAvailabilityDto } from "@/lib/types";

// Personelin bildirdiği, onay bekleyen saatler. Onaylanınca müsaitliğe yazılır ve çizelgede uyarır.
export default function AvailabilityRequests({
  requests,
  onApproved,
}: {
  requests: PendingAvailabilityDto[];
  onApproved: (items: PendingAvailabilityDto[]) => void; // aşağıdaki listeye hemen düşsün
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const people = new Map<string, PendingAvailabilityDto[]>();
  for (const r of requests) people.set(r.userId, [...(people.get(r.userId) ?? []), r]);

  async function decide(key: string, ids: string[], approve: boolean) {
    setBusy(key);
    setMsg(null);
    try {
      await decideAvailabilities(ids, approve);
      if (approve) onApproved(requests.filter((r) => ids.includes(r.id)));
      setMsg({ kind: "ok", text: approve ? "Onaylandı ve müsaitliğe yazıldı." : "Reddedildi, müsaitliğe yazılmadı." });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof ApiClientError ? e.message : "İşlem tamamlanamadı. Tekrar dene." });
    } finally {
      setBusy(null);
      router.refresh();
    }
  }

  const buttons = (key: string, ids: string[], who: string, all = false) => (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        className="max-sm:h-10"
        disabled={busy !== null}
        aria-label={`${who}: ${all ? "tümünü reddet" : "reddet"}`}
        onClick={() => decide(key, ids, false)}
      >
        {all ? "Tümünü reddet" : "Reddet"}
      </Button>
      <Button
        type="button"
        variant="success"
        className="max-sm:h-10"
        loading={busy === key}
        disabled={busy !== null}
        aria-label={`${who}: ${all ? "tümünü onayla" : "onayla"}`}
        onClick={() => decide(key, ids, true)}
      >
        {all ? "Tümünü onayla" : "Onayla"}
      </Button>
    </div>
  );

  return (
    <>
      {msg && (
        <Alert tone={msg.kind === "ok" ? "success" : "danger"} onDismiss={() => setMsg(null)}>
          {msg.text}
        </Alert>
      )}
      {requests.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader
            divider
            icon={<Hourglass />}
            title="Onay bekleyenler"
            description="Onaylarsan müsaitliğe yazılır ve çizelgede uyarı çıkar."
          />
          <div className="divide-y divide-line">
            {[...people.entries()].map(([userId, list]) => (
              <section key={userId} className="py-1.5">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2">
                  <h3 className="flex items-center gap-2.5 text-sm font-medium text-ink">
                    <Avatar name={list[0].userFullName} size="sm" />
                    {list[0].userFullName}
                  </h3>
                  {list.length > 1 && buttons(userId, list.map((r) => r.id), list[0].userFullName, true)}
                </div>
                <ul>
                  {[...list].sort(byWeekday).map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm text-ink">
                          {DAY_LABELS[r.dayOfWeek]} <span className="tabular-nums">{formatHoursOff(r)}</span>
                          {r.reason && <span className="text-muted"> · {r.reason}</span>}
                        </p>
                        {r.conflictCount > 0 && (
                          <p className="mt-0.5 text-xs text-warning-ink">
                            Bu saatlerde planlı {r.conflictCount} vardiyası var
                          </p>
                        )}
                      </div>
                      {buttons(r.id, [r.id], `${r.userFullName}, ${DAY_LABELS[r.dayOfWeek]}`)}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
