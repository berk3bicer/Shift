"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { giveShift, takeShift } from "@/lib/api-client";
import { formatDayShort, formatTime } from "@/lib/date";
import { Alert, Badge, Button, Card, CardHeader, EmptyState } from "@/components/ui";
import type { ShiftDto, ShiftPoolItemDto } from "@/lib/types";

// Personel Vardiya Havuzu: (1) kendi YAYINDAKİ vardiyanı havuza bırak (give), (2) havuzdaki
// açık/sunulmuş vardiyayı al (take). Kimlik JWT'den; client yalnızca shiftId söyler.
// Onay modu ApprovalRequired ise bırak/al Pending kalır (backend karar verir).
export default function StaffPool({
  offerable,
  pool,
  myName,
}: {
  offerable: ShiftDto[]; // kendi Yayında (status=1) vardiyalarım
  pool: ShiftPoolItemDto[];
  myName: string | null;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function run(id: string, fn: () => Promise<void>, okText: string) {
    setBusyId(id);
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: "ok", text: okText });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "İşlem başarısız." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {msg && (
        <Alert tone={msg.kind === "ok" ? "success" : "danger"} onDismiss={() => setMsg(null)}>
          {msg.text}
        </Alert>
      )}

      <Card>
        <CardHeader
          divider
          title="Havuza bırak"
          description="Yayındaki vardiyalarından birini başkasına sun."
        />
        {offerable.length === 0 ? (
          <EmptyState compact title="Bırakabileceğin vardiya yok" description="Yayındaki vardiyaların burada görünür." />
        ) : (
          <ul className="divide-y divide-line">
            {offerable.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{formatDayShort(s.startTime)}</p>
                  <p className="text-[13px] tabular-nums text-muted">
                    {formatTime(s.startTime)} – {formatTime(s.endTime)} · {s.positionName}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  loading={busyId === s.id}
                  onClick={() => run(s.id, () => giveShift(s.id), "Vardiya havuza sunuldu.")}
                >
                  Havuza bırak
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader divider title="Açık vardiyalar" description="Havuzdaki vardiyalardan birini üstlen." />
        {pool.length === 0 ? (
          <EmptyState compact icon={<Repeat />} title="Havuzda vardiya yok" description="Uygun bir vardiya çıkınca burada görünür." />
        ) : (
          <ul className="divide-y divide-line">
            {pool.map((p) => {
              const mine = p.userFullName != null && p.userFullName === myName;
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{formatDayShort(p.startTime)}</p>
                    <p className="text-[13px] tabular-nums text-muted">
                      {formatTime(p.startTime)} – {formatTime(p.endTime)} · {p.positionName}
                    </p>
                    <p className="mt-0.5 text-xs text-faint">
                      {p.branchName}
                      {p.userFullName ? ` · ${p.userFullName} sundu` : " · açık vardiya"}
                    </p>
                  </div>
                  {mine ? (
                    <Badge tone="accent">Senin</Badge>
                  ) : (
                    <Button
                      type="button"
                      variant="success"
                      size="lg"
                      loading={busyId === p.id}
                      onClick={() => run(p.id, () => takeShift(p.id), "Vardiya alındı.")}
                    >
                      Al
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
