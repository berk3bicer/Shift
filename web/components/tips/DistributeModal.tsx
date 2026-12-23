"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiClientError, distributeTips, fetchTipPreview } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { addDaysIso, formatDayRange, mondayOf } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { amountText, isAdjusted, parseShare, splitTips } from "@/lib/tips";
import type { TipPreviewDto } from "@/lib/types";
import { Alert, Button, Field, Input, Modal, ModalBody, ModalFooter, Skeleton } from "@/components/ui";

type Edit = { hours: string; points: string };

// Bahşiş dağıtımı: tarih ve tutar yazılır, saatler puantajdan gelir, paylar yazarken görünür.
export default function DistributeModal({ branchId, meId, today, onClose, onDone }: {
  branchId: string; meId: string; today: string; onClose: () => void; onDone: (id: string) => void;
}) {
  const monday = mondayOf(new Date(`${today}T00:00:00.000Z`));
  const presets = [
    { label: "Geçen hafta", from: addDaysIso(monday, -7), to: addDaysIso(monday, -1) },
    { label: "Bu hafta", from: monday, to: today },
    { label: "Dün", from: addDaysIso(today, -1), to: addDaysIso(today, -1) },
  ];
  const [from, setFrom] = useState(presets[0].from);
  const [to, setTo] = useState(presets[0].to);
  const [amount, setAmount] = useState("");
  const [loaded, setLoaded] = useState<{ key: string; data: TipPreviewDto | null; error?: string } | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [showIdle, setShowIdle] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = `${from}|${to}`;
  const datesOk = !!from && !!to && from <= to && to <= today;
  const preview = loaded?.key === key ? loaded : null;

  useEffect(() => {
    if (!datesOk) return;
    let stale = false;
    fetchTipPreview(branchId, from, to)
      .then((data) => ({ key, data }))
      .catch((e) => ({ key, data: null, error: e instanceof ApiClientError ? e.message : "Çalışma saatleri okunamadı. Tekrar dene." }))
      .then((result) => {
        if (stale) return;
        setLoaded(result);
        setEdits({});
      });
    return () => { stale = true; };
  }, [branchId, from, to, key, datesOk]);

  const people = preview?.data?.people ?? [];
  const rows = people.map((p) => {
    const edit = edits[p.userId];
    const hours = edit ? parseShare(edit.hours) : p.hours;
    const points = edit ? parseShare(edit.points) : p.points;
    return { p, edit, hours, points, adjusted: isAdjusted(p, { hours, points }) };
  });
  const idle = rows.filter((r) => r.p.hours === 0 && !r.edit).length;
  const visible = showIdle ? rows : rows.filter((r) => r.p.hours > 0 || r.edit);
  const pool = parseShare(amount) ?? 0;
  const shares = splitTips(pool, visible.map((r) => ({ hours: r.hours ?? 0, points: r.points ?? 0 })));
  const invalid = visible.some((r) => r.hours === null || r.points === null || r.points > 10 || r.hours > 1000);
  const nothing = !!preview?.data && !invalid && visible.every((r) => !r.hours || !r.points);

  const setCell = (userId: string, field: keyof Edit, value: string) => {
    const p = people.find((x) => x.userId === userId)!;
    setEdits((all) => ({ ...all, [userId]: { ...(all[userId] ?? { hours: amountText(p.hours), points: amountText(p.points) }), [field]: value } }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!preview?.data) return;
    if (!pool) return setError("Bahşiş tutarını yaz.");
    if (invalid) return setError("Saat ve puanları kontrol et: saat 0 ile 1000, puan 0 ile 10 arasında olmalı.");
    setSaving(true);
    setError(null);
    try {
      onDone(await distributeTips({
        branchId, from, to, amount: pool,
        people: visible.map((r) => ({ userId: r.p.userId, hours: r.hours!, points: r.points! })),
      }));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Bahşiş dağıtılamadı. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Bahşiş dağıt" size="xl" onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit}>
        <ModalBody>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {presets.filter((x) => x.from <= x.to).map((x) => (
                <button
                  key={x.label}
                  type="button"
                  aria-pressed={from === x.from && to === x.to}
                  onClick={() => { setFrom(x.from); setTo(x.to); }}
                  className="min-h-10 desk:min-h-9 rounded-lg border border-line-strong px-3 text-[13px] font-medium text-ink transition-colors hover:border-line-hover aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
                >
                  {x.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="İlk gün" htmlFor="tip-from">
                <Input id="tip-from" type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} required />
              </Field>
              <Field label="Son gün" htmlFor="tip-to">
                <Input id="tip-to" type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} required />
              </Field>
              <div className="col-span-2 sm:col-span-1">
                <Field label="Toplanan bahşiş (TL)" htmlFor="tip-amount">
                  <Input id="tip-amount" inputMode="decimal" placeholder="0" autoComplete="off" data-autofocus value={amount} onChange={(e) => setAmount(e.target.value)} />
                </Field>
              </div>
            </div>

            {preview?.data && preview.data.overlaps.length > 0 && (
              <Alert tone="info">
                Bu günlerin bir kısmı daha önce dağıtılmış: {preview.data.overlaps.map((o) => `${formatDayRange(o.from, o.to)} (${formatMoney(o.amount)})`).join(", ")}. Yeni bir havuzsa devam et.
              </Alert>
            )}
            {preview?.data && preview.data.openClocks.length > 0 && (
              <Alert tone="warning">
                Çıkış kaydı eksik, o vardiyanın saati sayılmadı: {preview.data.openClocks.join(", ")}. Puantajı düzelt ya da saati buraya yaz.
              </Alert>
            )}

            {!datesOk ? (
              <p className="text-sm text-muted">İlk günü ve son günü seç; son gün bugünü geçemez.</p>
            ) : !preview ? (
              <div className="space-y-2" aria-label="Saatler yükleniyor">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
            ) : preview.error ? (
              <Alert tone="danger">{preview.error}</Alert>
            ) : (
              <div className="overflow-hidden rounded-lg border border-line">
                {visible.length === 0 ? (
                  <p className="px-4 py-5 text-sm text-muted">Bu tarihlerde puantaj kaydı yok.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="border-b border-line bg-subtle text-xs text-muted">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-left font-medium sm:px-4">Kişi</th>
                        <th scope="col" className="w-20 px-1 py-2 text-left font-medium sm:w-24">Saat</th>
                        <th scope="col" className="w-16 px-1 py-2 text-left font-medium sm:w-20">Puan</th>
                        <th scope="col" className="w-24 px-3 py-2 text-right font-medium sm:w-32 sm:px-4">Pay</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {visible.map((r, i) => (
                        <tr key={r.p.userId}>
                          <th scope="row" className="px-3 py-2 text-left font-medium text-ink sm:px-4">
                            {r.p.name}
                            <span className="block text-xs font-normal text-muted">
                              {r.p.userId === meId ? "Kendi satırını yalnız sahip değiştirir" : r.adjusted ? "Elle düzeltildi" : r.p.positionName ?? "Pozisyonu yok"}
                            </span>
                          </th>
                          {(["hours", "points"] as const).map((field) => (
                            <td key={field} className="px-1 py-2">
                              <Input
                                inputMode="decimal"
                                autoComplete="off"
                                aria-label={`${r.p.name}: ${field === "hours" ? "saat" : "puan"}`}
                                aria-invalid={r[field] === null || undefined}
                                className="px-2! tabular-nums"
                                disabled={r.p.userId === meId}
                                value={r.edit ? r.edit[field] : amountText(r.p[field])}
                                onChange={(e) => setCell(r.p.userId, field, e.target.value)}
                              />
                            </td>
                          ))}
                          <td className={cn("px-3 py-2 text-right tabular-nums sm:px-4", shares[i] > 0 ? "font-medium text-ink" : "text-muted")}>{formatMoney(shares[i])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {idle > 0 && !showIdle && (
                  <button type="button" onClick={() => setShowIdle(true)} className="block min-h-11 w-full border-t border-line px-4 text-left text-[13px] font-medium text-ink hover:bg-subtle">
                    Girişi olmayan {idle} kişiyi de göster
                  </button>
                )}
              </div>
            )}
            {nothing && visible.length > 0 && <p className="text-[13px] text-muted">Paylaşacak saat yok; herkesin saati ya da puanı sıfır.</p>}
            {error && <Alert tone="danger">{error}</Alert>}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving} disabled={!preview?.data || visible.length === 0 || nothing}>Dağıt ve haber ver</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
