"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, respondCover } from "@/lib/api-client";
import { arrivalOptions } from "@/lib/cover";
import { formatDayLong, formatTime } from "@/lib/date";
import { useReveal } from "@/lib/use-reveal";
import type { MyCoverOfferDto } from "@/lib/types";
import { Alert, Button, Card, CardHeader, Field, Select } from "@/components/ui";

// "Gelebilir misin?": yöneticinin sorduğu vardiyalar. İlk kabul eden alır, ayrıca onay beklenmez.
export default function StaffCover({
  offers,
  now,
  empty = null,
}: {
  offers: MyCoverOfferDto[];
  now: string;
  empty?: ReactNode; // soru yokken gösterilecek; az önce yanıt verdiyse onun yerine sonuç durur
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [arrive, setArrive] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const msgRef = useReveal(msg);

  async function respond(o: MyCoverOfferDto, accept: boolean) {
    const options = arrivalOptions(o.startTime, o.endTime, now);
    setBusy(`${o.id}${accept}`);
    setMsg(null);
    try {
      await respondCover(o.id, accept, accept ? arrive[o.id] ?? options[0]?.minutes ?? 0 : 0);
      setMsg({ ok: true, text: accept ? "Vardiya senin. Vardiyalarım sayfasında görebilirsin." : "Tamam, yöneticine iletildi." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiClientError ? e.message : "Yanıt gönderilemedi. Tekrar dene." });
    } finally {
      setBusy(null);
      router.refresh(); // başkası almış olabilir
    }
  }

  if (offers.length === 0 && !msg) return empty;

  return (
    <div className="space-y-4">
      {msg && (
        <Alert ref={msgRef} tone={msg.ok ? "success" : "danger"} onDismiss={() => setMsg(null)}>
          {msg.text}
        </Alert>
      )}
      {offers.length > 0 && (
        <Card>
          <CardHeader divider title="Gelebilir misin?" description="İlk kabul eden vardiyayı alır. Gelemiyorsan sorun değil." />
          <ul className="divide-y divide-line">
            {offers.map((o) => {
              const options = arrivalOptions(o.startTime, o.endTime, now);
              return (
                <li key={o.id} className="space-y-3 px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold text-ink">{formatDayLong(o.startTime.slice(0, 10))}</p>
                    <p className="text-lg font-semibold tabular-nums text-ink">
                      {formatTime(o.startTime)} – {formatTime(o.endTime)}
                    </p>
                    <p className="text-[13px] text-muted">
                      {o.positionName} · {o.branchName}
                    </p>
                    {o.note && <p className="mt-1.5 text-sm text-ink-soft">{o.note}</p>}
                  </div>
                  {options.length > 0 && (
                    <Field label="Ne zaman gelebilirsin?" htmlFor={`arrive-${o.id}`} hint="Vardiyan bu saate göre başlar, geç kalmış sayılmazsın.">
                      <Select
                        id={`arrive-${o.id}`}
                        controlSize="lg"
                        value={arrive[o.id] ?? options[0].minutes}
                        onChange={(e) => setArrive((cur) => ({ ...cur, [o.id]: Number(e.target.value) }))}
                      >
                        {options.map((x) => (
                          <option key={x.minutes} value={x.minutes}>{x.label}</option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Button type="button" size="lg" variant="secondary" loading={busy === `${o.id}false`} disabled={!!busy} onClick={() => respond(o, false)}>
                      Gelemem
                    </Button>
                    <Button type="button" size="lg" loading={busy === `${o.id}true`} disabled={!!busy} onClick={() => respond(o, true)}>
                      Gelirim
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
