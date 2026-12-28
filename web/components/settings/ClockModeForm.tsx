"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MousePointerClick, Plus, QrCode, Trash2 } from "lucide-react";
import { ApiClientError, saveBreakTypes, updateClockRule } from "@/lib/api-client";
import { Alert, Button, Card, CardBody, CardFooter, Checkbox, Field, FormSection, IconButton, Input, Select } from "@/components/ui";
import type { BreakTypeDto } from "@/lib/types";
import SaveButton from "./SaveButton";

const MODES = [
  { requireQr: true, icon: QrCode, title: "Yalnız QR", text: "Personelde düğme görünmez, saatler şubedeki kod okutularak yazılır." },
  { requireQr: false, icon: MousePointerClick, title: "Düğmeler", text: "Personel Giriş, Çıkış ve Mola düğmelerini görür; her basış yöneticinin onayına düşer." },
];

const MAX_TYPES = 6;
type Row = { key: string; id?: string; name: string; minutes: string; deduction: number };
const rowsOf = (types: BreakTypeDto[]): Row[] => types.map((t) => ({ key: t.id, id: t.id, name: t.name, minutes: String(t.minutes), deduction: t.deduction }));

// Giriş, çıkış ve molanın nasıl yapılacağı. Mesai kurallarından ayrı kaydedilir.
export default function ClockModeForm(props: { requireQr: boolean; trackBreaks: boolean; breakTypes: BreakTypeDto[]; canEdit: boolean }) {
  const router = useRouter();
  const [requireQr, setRequireQr] = useState(props.requireQr);
  const [trackBreaks, setTrackBreaks] = useState(props.trackBreaks);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [rows, setRows] = useState(() => rowsOf(props.breakTypes));
  const [added, setAdded] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  // Sunucudaki liste değişince (kayıttan sonra yeni id'ler) satırlar yenilenir; yoksa tür iki kez eklenirdi.
  const server = JSON.stringify(props.breakTypes);
  const [seen, setSeen] = useState(server);
  if (seen !== server) {
    setSeen(server);
    setRows(rowsOf(props.breakTypes));
  }
  const change = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving || refreshing) return;
    setError(null);
    setSaved(false);
    setSaving(true);
    const reason = (err: unknown) => (err instanceof ApiClientError ? err.message : "Bilinmeyen hata.");
    let ruleSaved = false;
    try {
      await updateClockRule({ requireQrClock: requireQr, trackBreaks });
      ruleSaved = true;
      if (trackBreaks && rows.length > 0) await saveBreakTypes(rows.map((r) => ({ id: r.id, name: r.name.trim(), minutes: Number(r.minutes), deduction: r.deduction })));
      setSaved(true);
    } catch (err) {
      setError(
        ruleSaved ? `Yöntem kaydedildi ama mola türleri kaydedilemedi. ${reason(err)}`
        : `Yöntem kaydedilmedi${trackBreaks ? ", mola türleri de gönderilmedi" : ""}. ${reason(err)}`,
      );
    } finally {
      setSaving(false);
      if (ruleSaved) startRefresh(() => router.refresh());
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <FormSection title="Giriş, çıkış ve mola" description="Personel saatlerini nasıl yazdırır.">
        <Card>
          <CardBody className="space-y-4">
            {error && <Alert tone="danger" title="Kaydedilemedi" onDismiss={() => setError(null)}>{error}</Alert>}
            {saved && <Alert tone="success" onDismiss={() => setSaved(false)}>Ayar kaydedildi.</Alert>}
            <fieldset disabled={!props.canEdit} className="min-w-0 space-y-4">
              <legend className="sr-only">Giriş ve çıkış yöntemi</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {MODES.map((m) => (
                  <label
                    key={m.title}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-line-strong p-3.5 transition-colors hover:border-line-hover has-checked:border-ink has-checked:bg-subtle/60 has-disabled:cursor-default"
                  >
                    <input type="radio" name="clock-mode" checked={requireQr === m.requireQr} onChange={() => setRequireQr(m.requireQr)} className="mt-0.5 size-4 shrink-0 accent-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">{m.title}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">{m.text}</span>
                    </span>
                    <m.icon aria-hidden="true" className="size-5 shrink-0 text-muted" />
                  </label>
                ))}
              </div>
              <label className="flex cursor-pointer items-start gap-3">
                <Checkbox className="mt-0.5" checked={trackBreaks} onChange={(e) => setTrackBreaks(e.target.checked)} />
                <span>
                  <span className="block text-sm font-medium text-ink">Molaları da kaydet</span>
                  <span className="block text-[13px] text-muted">Personel molaya çıkışını ve dönüşünü yazdırır.</span>
                </span>
              </label>
              {trackBreaks && (
                <div className="space-y-3 border-t border-line pt-4">
                  <h3 className="text-sm font-semibold text-ink">Mola türleri</h3>
                  <ul className="space-y-4 sm:space-y-3">
                    {rows.map((r, i) => (
                      <li key={r.key} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_13.5rem_auto]">
                        <div className="col-span-3 sm:col-span-1">
                          <Field label="Adı" htmlFor={`break-name-${r.key}`}>
                            <Input id={`break-name-${r.key}`} value={r.name} onChange={(e) => change(r.key, { name: e.target.value })} maxLength={40} required />
                          </Field>
                        </div>
                        <Field label="Süre (dk)" htmlFor={`break-minutes-${r.key}`}>
                          <Input id={`break-minutes-${r.key}`} type="number" min="1" max="240" step="1" value={r.minutes} onChange={(e) => change(r.key, { minutes: e.target.value })} required />
                        </Field>
                        <Field label="Kesinti" htmlFor={`break-deduction-${r.key}`}>
                          <Select id={`break-deduction-${r.key}`} value={r.deduction} onChange={(e) => change(r.key, { deduction: Number(e.target.value) })}>
                            <option value={0}>Düşülmez</option>
                            <option value={1}>Düşülür</option>
                            <option value={2}>Yalnız aşan süre düşülür</option>
                          </Select>
                        </Field>
                        <IconButton type="button" label={`Mola türünü sil: ${r.name || `${i + 1}. tür`}`} disabled={rows.length === 1} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                          <Trash2 />
                        </IconButton>
                      </li>
                    ))}
                  </ul>
                  {rows.length < MAX_TYPES && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      leftIcon={<Plus />}
                      onClick={() => { setAdded(added + 1); setRows((all) => [...all, { key: `new-${added}`, name: "", minutes: "15", deduction: 0 }]); }}
                    >
                      Tür ekle
                    </Button>
                  )}
                </div>
              )}
            </fieldset>
            {!props.canEdit && <p className="text-[13px] text-muted">Bunu yalnız işletme sahibi ya da izin verdiği roller değiştirebilir.</p>}
          </CardBody>
          {props.canEdit && (
            <CardFooter>
              <SaveButton loading={saving || refreshing} />
            </CardFooter>
          )}
        </Card>
      </FormSection>
    </form>
  );
}
