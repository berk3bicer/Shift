"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { giveShift, takeShift, withdrawShift } from "@/lib/api-client";
import { formatDayShort, formatTime } from "@/lib/date";
import { useReveal } from "@/lib/use-reveal";
import { Alert, Badge, Button, Card, CardHeader, EmptyState } from "@/components/ui";
import type { MyPoolOfferDto, ShiftDto, ShiftPoolItemDto } from "@/lib/types";

// Personel Vardiya Havuzu: (1) kendi YAYINDAKİ vardiyanı havuza bırak (give), kimse almadan
// geri çek (withdraw), (2) havuzdaki açık/sunulmuş vardiyayı al (take). Kimlik JWT'den; client yalnızca shiftId söyler.
// Onay modu ApprovalRequired ise bırak/al Pending kalır (backend karar verir).
export default function StaffPool({
  offers,
  offerable,
  pool,
}: {
  offers: MyPoolOfferDto[]; // havuza bıraktıklarım, henüz alınmamış
  offerable: ShiftDto[]; // kendi Yayında (status=1) vardiyalarım
  pool: ShiftPoolItemDto[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const msgRef = useReveal(msg);

  async function run(id: string, fn: () => Promise<string>) {
    setBusyId(id);
    setMsg(null);
    try {
      setMsg({ kind: "ok", text: await fn() });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "İşlem başarısız." });
      router.refresh(); // en sık neden: vardiya bu arada değişti (biri aldı)
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6 panel:lg:grid panel:lg:grid-cols-2 panel:lg:items-start panel:lg:gap-6 panel:lg:space-y-0">
      {msg && (
        <Alert className="panel:lg:col-span-full" ref={msgRef} tone={msg.kind === "ok" ? "success" : "danger"} onDismiss={() => setMsg(null)}>
          {msg.text}
        </Alert>
      )}

      {offers.length > 0 && (
        <Card className="panel:lg:col-span-full">
          <CardHeader
            divider
            title="Havuza bıraktıkların"
            description="Biri alana kadar vardiya senin. Vazgeçersen geri çek."
          />
          <ul className="divide-y divide-line">
            {offers.map((o) => (
              <li key={o.shiftId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{formatDayShort(o.startTime)}</p>
                  <p className="text-[13px] tabular-nums text-muted">
                    {formatTime(o.startTime)} – {formatTime(o.endTime)} · {o.positionName}
                  </p>
                  <Badge tone={o.awaitingApproval ? "neutral" : "warning"} className="mt-1.5">
                    {o.awaitingApproval ? "Yönetici onayı bekliyor" : "Havuzda"}
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  loading={busyId === o.shiftId}
                  onClick={() =>
                    run(o.shiftId, async () => {
                      await withdrawShift(o.shiftId);
                      return "Vardiya geri çekildi, yine senin.";
                    })
                  }
                >
                  Geri çek
                </Button>
              </li>
            ))}
          </ul>
        </Card>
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
                  onClick={() =>
                    run(s.id, async () =>
                      (await giveShift(s.id))
                        ? "Talebin yöneticiye gitti. Onaylayınca vardiya havuza düşer."
                        : "Vardiya havuza bırakıldı.",
                    )
                  }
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
            {pool.map((p) => (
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
                <Button
                  type="button"
                  variant="success"
                  size="lg"
                  loading={busyId === p.id}
                  onClick={() =>
                    run(p.id, async () =>
                      (await takeShift(p.id))
                        ? "Talebin yöneticiye gitti. Onaylayınca vardiya senin olur."
                        : "Vardiya alındı.",
                    )
                  }
                >
                  Al
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
