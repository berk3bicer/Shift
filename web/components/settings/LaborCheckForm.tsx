"use client";

import { useState } from "react";
import SaveButton from "./SaveButton";
import { useRouter } from "next/navigation";
import type { LaborCheckSettingsDto } from "@/lib/types";
import { updateLaborCheckSettings, ApiClientError } from "@/lib/api-client";
import { Alert, Card, CardBody, CardFooter, Checkbox, Field, Select, FormSection } from "@/components/ui";

const MODE_HINT = [
  "Çizelgede kanunla ilgili hiçbir şey gösterilmez.",
  "Sınırı aşan yerler çizelgede sessizce gösterilir. Hiçbir işlemi durdurmaz.",
  "Sınırı aşan plan, gerekçe yazılmadan yayınlanamaz. Havuzdan böyle bir alım yönetici onayına düşer.",
];

const RULES = [
  { id: 1, label: "Günlük çalışma", detail: "11 saat" },
  { id: 2, label: "Gece çalışması", detail: "7,5 saat" },
  { id: 3, label: "İki vardiya arası dinlenme", detail: "11 saat" },
  { id: 4, label: "Hafta tatili", detail: "7 günde 24 saat" },
  { id: 5, label: "Yıllık fazla mesai", detail: "270 saat" },
];

export default function LaborCheckForm({ initial, canEdit }: { initial: LaborCheckSettingsDto; canEdit: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      await updateLaborCheckSettings(value);
      setResult({ ok: true, text: "Kanun denetimi ayarı kaydedildi." });
      router.refresh();
    } catch (err) {
      setResult({ ok: false, text: err instanceof ApiClientError ? err.message : "Ayar kaydedilemedi." });
    } finally {
      setSaving(false);
    }
  }

  const toggle = (id: number, on: boolean) =>
    setValue({
      ...value,
      disabledRules: on ? value.disabledRules.filter((r) => r !== id) : [...value.disabledRules, id],
    });

  return (
    <form onSubmit={onSubmit}>
      <fieldset disabled={!canEdit} className="min-w-0">
        <FormSection title="Kanun denetimi" description="Çizelge İş Kanunu sınırlarına ne kadar sıkı bakılsın?">
          <Card>
            <CardBody className="space-y-6">
              {result && (
                <Alert tone={result.ok ? "success" : "danger"} onDismiss={() => setResult(null)}>
                  {result.text}
                </Alert>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Denetim" htmlFor="labor-mode" hint={MODE_HINT[value.mode]}>
                  <Select
                    id="labor-mode"
                    value={value.mode}
                    onChange={(e) => setValue({ ...value, mode: Number(e.target.value) })}
                  >
                    <option value={0}>Kapalı</option>
                    <option value={1}>Yalnızca bilgi ver</option>
                    <option value={2}>Yayınlarken gerekçe iste</option>
                  </Select>
                </Field>
                {value.mode !== 0 && (
                  <Field
                    label="Esneklik payı"
                    htmlFor="labor-tolerance"
                    hint="Sınırı bu kadar aşan durumlar gösterilmez. Kanundaki sınırı değiştirmez."
                  >
                    <Select
                      id="labor-tolerance"
                      value={value.toleranceMinutes}
                      onChange={(e) => setValue({ ...value, toleranceMinutes: Number(e.target.value) })}
                    >
                      <option value={0}>Pay yok</option>
                      <option value={15}>15 dakika</option>
                      <option value={30}>30 dakika</option>
                      <option value={60}>1 saat</option>
                      <option value={120}>2 saat</option>
                    </Select>
                  </Field>
                )}
              </div>
              {value.mode !== 0 && (
                <fieldset className="min-w-0 border-t border-line pt-6">
                  <legend className="sr-only">Bakılacak kurallar</legend>
                  <p aria-hidden="true" className="text-sm font-semibold text-ink">Bakılacak kurallar</p>
                  <div className="mt-2 grid sm:grid-cols-2 sm:gap-x-4">
                    {RULES.map((r) => (
                      <label key={r.id} className="flex min-h-10 cursor-pointer items-center gap-3 py-1.5">
                        <Checkbox
                          checked={!value.disabledRules.includes(r.id)}
                          onChange={(e) => toggle(r.id, e.target.checked)}
                        />
                        <span className="text-sm text-ink">
                          {r.label} <span className="text-muted">({r.detail})</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </CardBody>
            {canEdit && (
              <CardFooter>
                <SaveButton loading={saving} />
              </CardFooter>
            )}
          </Card>
        </FormSection>
      </fieldset>
    </form>
  );
}
