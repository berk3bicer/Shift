"use client";

import { useState } from "react";
import SaveButton from "./SaveButton";
import { useRouter } from "next/navigation";
import { updatePayVisibility } from "@/lib/api-client";
import { Alert, Card, CardBody, CardFooter, Checkbox, FormSection } from "@/components/ui";

export default function StaffPayForm({ initial, canEdit }: { initial: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [show, setShow] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      await updatePayVisibility(show);
      setResult({ ok: true, text: "Ayar kaydedildi." });
      router.refresh();
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Ayar kaydedilemedi." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <FormSection title="Personelin saat ekranı" description="Herkes yalnız kendi saatlerini görür.">
        <Card>
          <CardBody className="space-y-4">
            {result && <Alert tone={result.ok ? "success" : "danger"} onDismiss={() => setResult(null)}>{result.text}</Alert>}
            <label className="flex items-start gap-3">
              <Checkbox className="mt-0.5" disabled={!canEdit} checked={show} onChange={(e) => setShow(e.target.checked)} />
              <span>
                <span className="block text-sm font-medium text-ink">Personel tahmini kazancını da görsün</span>
                <span className="block text-[13px] text-muted">
                  Saat ücreti ve tutar “Saatlerim” ekranında görünür. Kapatırsan yalnız çalıştığı saatler kalır.
                </span>
              </span>
            </label>
            {!canEdit && <p className="text-[13px] text-muted">Yalnız işletme sahibi değiştirir.</p>}
          </CardBody>
          {canEdit && (
            <CardFooter>
              <SaveButton loading={saving} />
            </CardFooter>
          )}
        </Card>
      </FormSection>
    </form>
  );
}
