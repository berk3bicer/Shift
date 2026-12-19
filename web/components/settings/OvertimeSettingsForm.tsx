"use client";

import { useState } from "react";
import type { OvertimeSettingsDto } from "@/lib/types";
import { updateOvertimeSettings, ApiClientError } from "@/lib/api-client";
import { Clock } from "lucide-react";
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, Field, Input, PageHeader } from "@/components/ui";
import { useRouter } from "next/navigation";

export default function OvertimeSettingsForm({
  initialSettings,
}: {
  initialSettings: OvertimeSettingsDto;
}) {
  const router = useRouter();
  const [formData, setFormData] = useState<OvertimeSettingsDto>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setSaving(true);
    
    try {
      await updateOvertimeSettings(formData);
      setSuccess(true);
      router.refresh();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Ayarlar kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  const num = (v: string) => Number(v);

  return (
    <>
      <PageHeader title="Ayarlar" description="Fazla mesai kuralları ve işletme tercihleri." />

      <div className="max-w-3xl space-y-6">
        {error && <Alert tone="danger" title="Kaydedilemedi" onDismiss={() => setError(null)}>{error}</Alert>}
        {success && <Alert tone="success" onDismiss={() => setSuccess(false)}>Ayarlar kaydedildi.</Alert>}

        <form onSubmit={onSubmit}>
          <Card>
            <CardHeader
              icon={<Clock />}
              title="Fazla mesai"
              description="Eşik, çarpanlar ve gece çalışma penceresi."
              divider
            />
            <CardBody className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Haftalık mesai eşiği"
                  htmlFor="ot-threshold"
                  hint="Saat. Bu süreyi aşan çalışma fazla mesai sayılır (İş Kanunu: 45)."
                >
                  <Input
                    id="ot-threshold"
                    type="number"
                    step="0.5"
                    min="0"
                    value={formData.weeklyOvertimeThresholdHours}
                    onChange={e => setFormData({ ...formData, weeklyOvertimeThresholdHours: num(e.target.value) })}
                  />
                </Field>
                <Field
                  label="Fazla mesai çarpanı"
                  htmlFor="ot-multiplier"
                  hint="Katsayı (×). %50 zam için 1,5."
                >
                  <Input
                    id="ot-multiplier"
                    type="number"
                    step="0.1"
                    min="1"
                    value={formData.overtimeMultiplier}
                    onChange={e => setFormData({ ...formData, overtimeMultiplier: num(e.target.value) })}
                  />
                </Field>
                <Field label="Gece çalışma çarpanı" htmlFor="ot-night" hint="Katsayı (×).">
                  <Input
                    id="ot-night"
                    type="number"
                    step="0.1"
                    min="1"
                    value={formData.nightMultiplier}
                    onChange={e => setFormData({ ...formData, nightMultiplier: num(e.target.value) })}
                  />
                </Field>
                <Field label="Hafta sonu çarpanı" htmlFor="ot-weekend" hint="Katsayı (×).">
                  <Input
                    id="ot-weekend"
                    type="number"
                    step="0.1"
                    min="1"
                    value={formData.weekendMultiplier}
                    onChange={e => setFormData({ ...formData, weekendMultiplier: num(e.target.value) })}
                  />
                </Field>
                <Field label="Resmi tatil çarpanı" htmlFor="ot-holiday" hint="Katsayı (×).">
                  <Input
                    id="ot-holiday"
                    type="number"
                    step="0.1"
                    min="1"
                    value={formData.holidayMultiplier}
                    onChange={e => setFormData({ ...formData, holidayMultiplier: num(e.target.value) })}
                  />
                </Field>
              </div>

              <div className="border-t border-line pt-6">
                <h3 className="text-sm font-semibold text-ink">Gece çalışma penceresi</h3>
                <p className="mb-4 mt-0.5 text-[13px] text-muted">
                  Bu saat aralığına değen vardiyalar gece çarpanıyla primlenir (tüm vardiya). Varsayılan 22:00–06:00.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Gece başlangıcı" htmlFor="ot-night-start">
                    <Input
                      id="ot-night-start"
                      type="time"
                      value={formData.nightStart}
                      onChange={e => setFormData({ ...formData, nightStart: e.target.value })}
                    />
                  </Field>
                  <Field label="Gece bitişi" htmlFor="ot-night-end">
                    <Input
                      id="ot-night-end"
                      type="time"
                      value={formData.nightEnd}
                      onChange={e => setFormData({ ...formData, nightEnd: e.target.value })}
                    />
                  </Field>
                </div>
              </div>
            </CardBody>
            <CardFooter>
              <Button type="submit" loading={saving}>
                Kaydet
              </Button>
            </CardFooter>
          </Card>
        </form>
      </div>
    </>
  );
}
